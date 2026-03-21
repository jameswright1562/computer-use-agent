import { Readable } from 'node:stream'
import type { Agent } from '../types'
import { AgentToolName, ChatMessage, CODEX_MODELS, TOOL_DEFINITIONS, type CodexConfig, type Model } from '@computer-use-agent/shared'
import { CodexAuthManager, type CodexAuthTokens } from './codex-auth'
import { buildSystemPrompt } from '../prompts'
import { Helpers } from '../tools/helpers'

const CODEX_RESPONSES_URL = 'https://chatgpt.com/backend-api/codex/responses'
const MAX_TOOL_TURNS = 8

type CodexToolCall = {
    callId: string
    name: string
    arguments: string
}

type CodexConversationItem =
    | {
          role: 'user' | 'assistant' | 'system'
          content: Array<{ type: 'input_text' | 'output_text'; text: string }>
      }
    | {
          type: 'function_call'
          call_id: string
          name: string
          arguments: string
      }
    | {
          type: 'function_call_output'
          call_id: string
          output: string
      }

type CodexSsePayload = {
    delta?: string
    detail?: string
    error?: { message?: string } | string
    response?: {
        output_text?: string
        output?: Array<{
            content?: Array<{
                text?: string
            }>
        }>
    }
}

export class CodexAgent implements Agent<'codex'> {
    type = 'codex' as const
    private config: CodexConfig
    private authManager: CodexAuthManager

    defaultModels?: Model[] = CODEX_MODELS

    constructor(config: CodexConfig) {
        this.config = config
        this.authManager = new CodexAuthManager({
            authPath: config.credentials.authPath,
        })
    }

    getConfig(): CodexConfig {
        return this.config
    }

    setConfig(config: CodexConfig): void {
        this.config = config
        this.authManager = new CodexAuthManager({
            authPath: config.credentials.authPath,
        })
    }

    async getModels(): Promise<Model[]> {
        return CODEX_MODELS
    }

    async sendMessage(message: string, modelId?: string, chatId?: string, history?: ChatMessage[]): Promise<Readable> {
        void chatId

        const auth = await this.authManager.getAccessToken(false)
        const instructions = buildSystemPrompt(true, Object.values(TOOL_DEFINITIONS).map((x) => x.name), message)

        const transcript: CodexConversationItem[] = [
            ...toCodexInputItems(history ?? []),
            {
                role: 'user',
                content: [{ type: 'input_text', text: message }],
            },
        ]

        return Readable.from(this.runConversationLoop({ auth, modelId, instructions, transcript }))
    }

    private async *runConversationLoop(input: {
        auth: CodexAuthTokens
        modelId?: string
        instructions: string
        transcript: CodexConversationItem[]
    }): AsyncGenerator<string> {
        const { auth, modelId, instructions, transcript } = input

        for (let turn = 1; turn <= MAX_TOOL_TURNS; turn += 1) {
            const requestBody: Record<string, unknown> = {
                model: modelId || this.config.model.id,
                instructions,
                input: transcript,
                stream: true,
                store: false,
                tools: Object.values(TOOL_DEFINITIONS).map((tool) => ({
                    type: 'function' as const,
                    name: tool.name,
                    description: tool.description,
                    parameters: normalizeToolSchema(tool.parameters.toJSONSchema()),
                    strict: false,
                })),
                tool_choice: 'auto',
            }

            const response = await this.requestCodexResponseStream(requestBody, auth)
            const parsed = await this.consumeCodexSse(response)

            for (const delta of parsed.textDeltas) {
                yield `event: message\n`
                yield `data: ${JSON.stringify({ type: 'text-delta', delta })}\n\n`
            }

            if (parsed.toolCalls.length === 0) {
                return
            }

            for (const toolCall of parsed.toolCalls) {
                try {
                    const parameters = toolCall.arguments.trim().length > 0 ? JSON.parse(toolCall.arguments) : {}

                    const result = await Helpers.executeTool({
                        name: toolCall.name as AgentToolName,
                        parameters,
                    })

                    yield `event: tool-result\n`
                    yield `data: ${JSON.stringify({
                        type: 'tool-result',
                        toolName: toolCall.name,
                        callId: toolCall.callId,
                        result,
                    })}\n\n`

                    transcript.push({
                        type: 'function_call',
                        call_id: toolCall.callId,
                        name: toolCall.name,
                        arguments: toolCall.arguments,
                    })
                    transcript.push({
                        type: 'function_call_output',
                        call_id: toolCall.callId,
                        output: JSON.stringify(result),
                    })
                } catch (error) {
                    const message = error instanceof Error ? error.message : 'Unknown tool error'

                    yield `event: error\n`
                    yield `data: ${JSON.stringify({ type: 'tool-error', error: message })}\n\n`

                    transcript.push({
                        type: 'function_call',
                        call_id: toolCall.callId,
                        name: toolCall.name,
                        arguments: toolCall.arguments,
                    })
                    transcript.push({
                        type: 'function_call_output',
                        call_id: toolCall.callId,
                        output: JSON.stringify({ error: message }),
                    })
                }
            }
        }

        throw new Error(`Codex agent reached max tool turns (${MAX_TOOL_TURNS}) before completion.`)
    }

    private async requestCodexResponseStream(requestBody: Record<string, unknown>, auth: CodexAuthTokens): Promise<Response> {
        let response = await this.performCodexRequest(requestBody, auth)

        if (response.status === 401 || response.status === 403) {
            const refreshed = await this.authManager.refreshTokens(auth)
            response = await this.performCodexRequest(requestBody, refreshed)
        }

        if (!response.ok) {
            throw await this.buildCodexHttpError(response)
        }

        return response
    }

    private async performCodexRequest(payload: Record<string, unknown>, auth: CodexAuthTokens): Promise<Response> {
        return fetch(CODEX_RESPONSES_URL, {
            method: 'POST',
            headers: {
                ...this.buildAuthHeaders(auth),
                'Content-Type': 'application/json',
                Accept: 'text/event-stream',
            },
            body: JSON.stringify(payload),
        })
    }

    private buildAuthHeaders(auth: CodexAuthTokens) {
        return {
            ...(auth.accountId ? { 'ChatGPT-Account-Id': auth.accountId } : {}),
            Authorization: `Bearer ${auth.accessToken}`,
        }
    }

    private async consumeCodexSse(response: Response): Promise<{ textDeltas: string[]; toolCalls: CodexToolCall[] }> {
        if (!response.body) {
            throw new Error('Codex returned an empty response body.')
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()

        let buffer = ''
        const textDeltas: string[] = []
        const toolCallsByItemId = new Map<string, { name?: string; arguments: string; callId?: string }>()

        while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })
            const frames = buffer.split('\n\n')
            buffer = frames.pop() ?? ''

            for (const frame of frames) {
                const parsed = parseSseFrame(frame)
                if (!parsed) continue

                const { event, data } = parsed
                const payload = parseJson<CodexSsePayload>(data)
                const raw = parseJson<Record<string, unknown>>(data) ?? {}

                if (event === 'response.output_text.delta') {
                    if (typeof payload?.delta === 'string' && payload.delta.length > 0) {
                        textDeltas.push(payload.delta)
                    }
                    continue
                }

                if (event === 'response.output_item.added') {
                    const item = raw.item as Record<string, unknown> | undefined
                    if (!item) continue

                    if (item.type === 'function_call' && typeof item.id === 'string') {
                        toolCallsByItemId.set(item.id, {
                            name: typeof item.name === 'string' ? item.name : undefined,
                            arguments: typeof item.arguments === 'string' ? item.arguments : '',
                            callId: typeof item.call_id === 'string' ? item.call_id : undefined,
                        })
                    }
                    continue
                }

                if (event === 'response.function_call_arguments.delta') {
                    const itemId = typeof raw.item_id === 'string' ? raw.item_id : undefined
                    const delta = typeof raw.delta === 'string' ? raw.delta : ''
                    if (!itemId) continue

                    const entry = toolCallsByItemId.get(itemId) ?? { arguments: '' }
                    entry.arguments += delta
                    toolCallsByItemId.set(itemId, entry)
                    continue
                }

                if (event === 'response.function_call_arguments.done') {
                    const itemId = typeof raw.item_id === 'string' ? raw.item_id : undefined
                    if (!itemId) continue

                    const entry = toolCallsByItemId.get(itemId) ?? { arguments: '' }
                    if (typeof raw.arguments === 'string') {
                        entry.arguments = raw.arguments
                    }
                    if (typeof raw.name === 'string') {
                        entry.name = raw.name
                    }
                    toolCallsByItemId.set(itemId, entry)
                    continue
                }

                if (event === 'response.output_item.done') {
                    const item = raw.item as Record<string, unknown> | undefined
                    if (!item) continue

                    if (item.type === 'function_call' && typeof item.id === 'string') {
                        const entry = toolCallsByItemId.get(item.id) ?? { arguments: '' }
                        if (typeof item.arguments === 'string') {
                            entry.arguments = item.arguments
                        }
                        if (typeof item.name === 'string') {
                            entry.name = item.name
                        }
                        if (typeof item.call_id === 'string') {
                            entry.callId = item.call_id
                        }
                        toolCallsByItemId.set(item.id, entry)
                    }
                    continue
                }

                if (event === 'response.failed' || event === 'error') {
                    const message =
                        (typeof payload?.error === 'string' ? payload.error : payload?.error?.message) ??
                        payload?.detail ??
                        'Codex stream failed.'
                    throw new Error(message)
                }
            }
        }

        const toolCalls: CodexToolCall[] = Array.from(toolCallsByItemId.values())
            .filter((entry): entry is { name: string; arguments: string; callId: string } =>
                typeof entry.name === 'string' &&
                entry.name.length > 0 &&
                typeof entry.callId === 'string' &&
                entry.callId.length > 0,
            )
            .map((entry) => ({
                callId: entry.callId,
                name: entry.name,
                arguments: entry.arguments,
            }))

        return { textDeltas, toolCalls }
    }

    private async buildCodexHttpError(response: Response): Promise<Error> {
        const text = await response.text()
        const detail = text.trim() || response.statusText || 'Request failed'
        return new Error(`Codex request failed (${response.status}): ${detail}`)
    }
}

function toCodexInputItems(
    history: ChatMessage[],
): Array<{ role: 'user' | 'assistant' | 'system'; content: Array<{ type: 'input_text' | 'output_text'; text: string }> }> {
    return history
        .filter((item) => item && typeof item.content === 'string' && item.content.trim().length > 0)
        .map((item) => {
            const role = toCodexRole(item.role)
            const contentType = role === 'user' ? 'input_text' : 'output_text'

            return {
                role,
                content: [
                    {
                        type: contentType,
                        text: item.content,
                    },
                ],
            }
        })
}

function toCodexRole(role: ChatMessage['role']): 'user' | 'assistant' | 'system' {
    if (role === 'assistant' || role === 'system') {
        return role
    }

    return 'user'
}

function normalizeToolSchema(schema: unknown): Record<string, unknown> {
    return normalizeSchemaNode(schema) as Record<string, unknown>
}

function normalizeSchemaNode(node: unknown): unknown {
    if (!node || typeof node !== 'object') {
        return node
    }

    if (Array.isArray(node)) {
        return node.map((item) => normalizeSchemaNode(item))
    }

    const input = node as Record<string, unknown>
    const output: Record<string, unknown> = {}

    for (const [key, value] of Object.entries(input)) {
        output[key] = normalizeSchemaNode(value)
    }

    if (output.type === 'object' && output.properties && typeof output.properties === 'object' && !Array.isArray(output.properties)) {
        const propertyKeys = Object.keys(output.properties as Record<string, unknown>)
        output.required = propertyKeys

        if (!('additionalProperties' in output)) {
            output.additionalProperties = false
        }
    }

    return output
}

function parseSseFrame(frame: string): { event: string; data: string } | null {
    const lines = frame
        .split('\n')
        .map((line) => line.trimEnd())
        .filter(Boolean)

    if (lines.length === 0) return null

    let event = 'message'
    const dataParts: string[] = []

    for (const line of lines) {
        if (line.startsWith('event:')) {
            event = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
            dataParts.push(line.slice(5).trim())
        }
    }

    return {
        event,
        data: dataParts.join('\n'),
    }
}

function parseJson<T>(value: string): T | null {
    try {
        return JSON.parse(value) as T
    } catch {
        return null
    }
}
