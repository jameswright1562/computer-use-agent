import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { CodexAuthManager } from '../codex-auth'

describe('CodexAuthManager', () => {
    let tempDir: string

    beforeEach(async () => {
        tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-auth-'))
    })

    afterEach(async () => {
        await fs.rm(tempDir, { recursive: true, force: true })
        jest.restoreAllMocks()
    })

    it('returns the current access token without refreshing when the auth file is fresh', async () => {
        const authPath = path.join(tempDir, 'auth.json')
        await fs.writeFile(
            authPath,
            JSON.stringify(
                {
                    auth_mode: 'chatgpt',
                    tokens: {
                        access_token: 'cached-access-token',
                        refresh_token: 'cached-refresh-token',
                        account_id: 'account-123',
                    },
                    last_refresh: new Date().toISOString(),
                },
                null,
                2
            )
        )

        const fetchSpy = jest.fn()
        const manager = new CodexAuthManager({
            authPath,
            fetchImpl: fetchSpy as unknown as typeof fetch,
        })

        const auth = await manager.getAccessToken()

        expect(auth.accessToken).toBe('cached-access-token')
        expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('refreshes stale chatgpt auth tokens and persists the new values', async () => {
        const authPath = path.join(tempDir, 'auth.json')
        await fs.writeFile(
            authPath,
            JSON.stringify(
                {
                    auth_mode: 'chatgpt',
                    tokens: {
                        access_token: 'stale-access-token',
                        refresh_token: 'stale-refresh-token',
                        account_id: 'account-123',
                    },
                    last_refresh: '2024-01-01T00:00:00.000Z',
                },
                null,
                2
            )
        )

        const fetchSpy = jest.fn(async () => {
            return {
                ok: true,
                status: 200,
                statusText: 'OK',
                json: async () => ({
                    access_token: 'fresh-access-token',
                    id_token: 'fresh-id-token',
                    refresh_token: 'fresh-refresh-token',
                }),
                text: async () => '',
            } as Response
        })

        const manager = new CodexAuthManager({
            authPath,
            fetchImpl: fetchSpy as unknown as typeof fetch,
            now: () => new Date('2026-03-19T00:00:00.000Z'),
        })

        const auth = await manager.getAccessToken()
        const persisted = JSON.parse(await fs.readFile(authPath, 'utf8')) as {
            tokens: { access_token: string; id_token: string; refresh_token: string; account_id: string }
            last_refresh: string
        }

        expect(fetchSpy).toHaveBeenCalledTimes(1)
        expect(auth.accessToken).toBe('fresh-access-token')
        expect(auth.refreshToken).toBe('fresh-refresh-token')
        expect(persisted.tokens.access_token).toBe('fresh-access-token')
        expect(persisted.tokens.id_token).toBe('fresh-id-token')
        expect(persisted.tokens.refresh_token).toBe('fresh-refresh-token')
        expect(persisted.last_refresh).toBe('2026-03-19T00:00:00.000Z')
    })
})
