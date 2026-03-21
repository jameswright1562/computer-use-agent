import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export interface CodexAuthFile {
    auth_mode?: string
    OPENAI_API_KEY?: string | null
    tokens?: {
        id_token?: string | null
        access_token?: string | null
        refresh_token?: string | null
        account_id?: string | null
    }
    last_refresh?: string | null
}

export interface CodexAuthTokens {
    accessToken: string
    idToken?: string
    refreshToken?: string
    accountId?: string | null
    lastRefresh?: string | null
    authMode?: string
    source: 'auth.json' | 'api-key'
}

export interface CodexAuthOptions {
    authPath?: string
    refreshUrl?: string
    clientId?: string
    fetchImpl?: typeof fetch
    now?: () => Date
}

const DEFAULT_REFRESH_URL = 'https://auth.openai.com/oauth/token'
const DEFAULT_CLIENT_ID = 'app_EMoamEEZ73f0CkXaXp7hrann'
const STALE_REFRESH_DAYS = 8
const REFRESH_PADDING_HOURS = 24

export class CodexAuthManager {
    private readonly authPath: string
    private readonly refreshUrl: string
    private readonly clientId: string
    private readonly fetchImpl: typeof fetch
    private readonly now: () => Date

    constructor(options: CodexAuthOptions = {}) {
        this.authPath = options.authPath ?? defaultCodexAuthPath()
        this.refreshUrl = options.refreshUrl ?? process.env.CODEX_REFRESH_TOKEN_URL_OVERRIDE ?? DEFAULT_REFRESH_URL
        this.clientId = options.clientId ?? DEFAULT_CLIENT_ID
        this.fetchImpl = options.fetchImpl ?? fetch
        this.now = options.now ?? (() => new Date())
    }

    getAuthPath(): string {
        return this.authPath
    }

    async getAccessToken(forceRefresh = false, _previousAccountId?: string | null): Promise<CodexAuthTokens> {
        const snapshot = await this.readAuthFile()

        if (snapshot.source === 'api-key') {
            return snapshot
        }

        if (!forceRefresh && !this.shouldRefresh(snapshot)) {
            return snapshot
        }

        return this.refreshTokens(snapshot)
    }

    async refreshTokens(snapshot?: CodexAuthTokens): Promise<CodexAuthTokens> {
        const current = snapshot ?? (await this.readAuthFile())

        if (current.source === 'api-key') {
            return current
        }

        if (!current.refreshToken) {
            throw new Error(`Codex auth file at ${this.authPath} does not contain a refresh token`)
        }

        const body = new URLSearchParams({
            grant_type: 'refresh_token',
            client_id: this.clientId,
            refresh_token: current.refreshToken,
        })

        const response = await this.fetchImpl(this.refreshUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: body.toString(),
        })

        if (!response.ok) {
            const errorText = await safeReadText(response)
            throw new Error(
                `Codex token refresh failed with ${response.status} ${response.statusText}${errorText ? `: ${errorText}` : ''}`
            )
        }

        const data = (await response.json()) as Partial<{
            access_token: string
            id_token: string
            refresh_token: string
            accessToken: string
            idToken: string
            refreshToken: string
        }>

        const accessToken = data.access_token ?? data.accessToken
        const idToken = data.id_token ?? data.idToken
        const refreshToken = data.refresh_token ?? data.refreshToken ?? current.refreshToken ?? null

        if (!accessToken || !idToken) {
            throw new Error('Codex token refresh response did not include access and ID tokens')
        }

        const nextAuth = await this.persistAuthFile({
            auth_mode: 'chatgpt',
            OPENAI_API_KEY: null,
            tokens: {
                access_token: accessToken,
                id_token: idToken,
                refresh_token: refreshToken,
                account_id: current.accountId ?? extractAccountId(idToken) ?? null,
            },
            last_refresh: this.now().toISOString(),
        })

        return {
            accessToken,
            idToken,
            refreshToken: refreshToken ?? undefined,
            accountId: nextAuth.tokens?.account_id ?? current.accountId ?? null,
            lastRefresh: nextAuth.last_refresh ?? undefined,
            authMode: nextAuth.auth_mode,
            source: 'auth.json',
        }
    }

    private async readAuthFile(): Promise<CodexAuthTokens> {
        try {
            const raw = await fs.readFile(this.authPath, 'utf8')
            const parsed = JSON.parse(raw) as CodexAuthFile
            const accessToken = parsed.tokens?.access_token?.trim() ?? null
            const camelAccessToken = (parsed.tokens as unknown as { accessToken?: string } | undefined)?.accessToken?.trim() ?? null
            const idToken = parsed.tokens?.id_token ?? (parsed.tokens as unknown as { idToken?: string } | undefined)?.idToken ?? undefined
            const refreshToken =
                parsed.tokens?.refresh_token ??
                (parsed.tokens as unknown as { refreshToken?: string } | undefined)?.refreshToken ??
                undefined

            if (typeof parsed.OPENAI_API_KEY === 'string' && parsed.OPENAI_API_KEY.trim()) {
                return {
                    accessToken: parsed.OPENAI_API_KEY.trim(),
                    authMode: 'apikey',
                    source: 'api-key',
                }
            }

            const token = accessToken ?? camelAccessToken
            if (!token) {
                throw new Error(`Codex auth file at ${this.authPath} is missing an access token`)
            }

            return {
                accessToken: token,
                idToken,
                refreshToken,
                accountId:
                    parsed.tokens?.account_id ??
                    (parsed.tokens as unknown as { accountId?: string } | undefined)?.accountId ??
                    extractAccountId(idToken ?? undefined),
                lastRefresh: parsed.last_refresh ?? undefined,
                authMode: parsed.auth_mode,
                source: 'auth.json',
            }
        } catch (error) {
            if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
                throw new Error(`Codex auth file not found at ${this.authPath}`, error)
            }

            throw error
        }
    }

    private shouldRefresh(tokens: CodexAuthTokens): boolean {
        const refreshToken = tokens.refreshToken?.trim()
        if (!refreshToken) {
            return false
        }

        const expiresAt = tokens.idToken ? extractJwtExp(tokens.idToken) ?? extractJwtExp(tokens.accessToken) : extractJwtExp(tokens.accessToken)
        if (expiresAt) {
            const refreshCutoff = expiresAt.getTime() - REFRESH_PADDING_HOURS * 60 * 60 * 1000
            if (this.now().getTime() >= refreshCutoff) {
                return true
            }
        }

        if (!tokens.lastRefresh) {
            return true
        }

        const refreshedAt = new Date(tokens.lastRefresh)
        if (Number.isNaN(refreshedAt.getTime())) {
            return true
        }

        const ageMs = this.now().getTime() - refreshedAt.getTime()
        return ageMs >= STALE_REFRESH_DAYS * 24 * 60 * 60 * 1000
    }

    private async persistAuthFile(authFile: CodexAuthFile): Promise<CodexAuthFile> {
        await fs.mkdir(path.dirname(this.authPath), { recursive: true })
        await fs.writeFile(this.authPath, `${JSON.stringify(authFile, null, 2)}\n`, 'utf8')
        return authFile
    }
}

function defaultCodexAuthPath(): string {
    const homeDir = process.env.USERPROFILE ?? os.homedir()
    return path.join(homeDir, '.codex', 'auth.json')
}

function extractJwtExp(token?: string | null): Date | null {
    if (!token) {
        return null
    }

    const parts = token.split('.')
    if (parts.length < 2) {
        return null
    }

    try {
        const payload = JSON.parse(Buffer.from(base64UrlToBase64(parts[1]), 'base64').toString('utf8')) as {
            exp?: number
        }

        if (!payload.exp) {
            return null
        }

        return new Date(payload.exp * 1000)
    } catch {
        return null
    }
}

function extractAccountId(token?: string | null): string | null {
    if (!token) {
        return null
    }

    const parts = token.split('.')
    if (parts.length < 2) {
        return null
    }

    try {
        const payload = JSON.parse(Buffer.from(base64UrlToBase64(parts[1]), 'base64').toString('utf8')) as {
            ['https://api.openai.com/auth']?: { chatgpt_account_id?: string }
        }

        return payload['https://api.openai.com/auth']?.chatgpt_account_id ?? null
    } catch {
        return null
    }
}

function base64UrlToBase64(value: string): string {
    return value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
}

async function safeReadText(response: Response): Promise<string> {
    try {
        return await response.text()
    } catch {
        return ''
    }
}
