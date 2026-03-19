import OpenAI from 'openai'
import { Readable } from 'node:stream'
import type { Agent } from '../types'
import { AgentToolName, CODEX_MODELS, type CodexConfig, type Model, TOOL_DEFINITIONS } from '@computer-use-agent/shared'
import { Helpers } from '../tools/helpers'
import { CodexAuthManager, type CodexAuthTokens } from './codex-auth'
import { Stream } from 'openai/core/streaming'
import { ResponseStreamEvent } from 'openai/resources/responses/responses'

interface OpenAIStreamChunk {
    id?: string
    choices?: Array<{
        delta?: {
            content?: string
            tool_calls?: Array<{
                id?: string
                type?: 'function'
                function?: {
                    name?: string
                    arguments?: string
                }
            }>
        }
        finish_reason?: string | null
    }>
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
        return this.withClient(async (client) => {
            try {
                const response = await client.models.list()

                return response.data.map((model) => ({
                    id: model.id,
                    label: model.id,
                    provider: 'codex' as const,
                }))
            } catch (error) {
                if (isUnauthorized(error)) {
                    throw error
                }

                console.error('Error fetching Codex models:', error)
                return this.defaultModels ?? []
            }
        })
    }

    async sendMessage(message: string, modelId?: string, chatId?: string): Promise<Readable> {
        const conversationId = chatId || 'default'
        const auth = await this.authManager.getAccessToken(false)
        const client = this.createClient(auth.accessToken)
        const stream = await this.executeWithAuthRetry(
            async (activeClient) => {
                const requestBody = {
                    model: modelId || this.config.model.id,
                    input: message,
                    stream: true,
                    parallel_tool_calls: true,
                    conversation: conversationId,
                    tools: Object.values(TOOL_DEFINITIONS).map((tool) => ({
                        type: 'function' as const,
                        name: tool.name,
                        description: tool.description,
                        parameters: tool.parameters.toJSONSchema(),
                        strict: true,
                    })),
                }

                const response = await activeClient.responses.create(requestBody, {
                    stream: true,
                })
                return this.generateStream(response as Stream<ResponseStreamEvent> & { _request_id?: string | null | undefined })
            },
            client,
            auth,
        )

        return Readable.from(stream)
    }

    private async withClient<T>(operation: (client: OpenAI) => Promise<T>): Promise<T> {
        const auth = await this.authManager.getAccessToken(false)
        const client = this.createClient(auth.accessToken)
        return this.executeWithAuthRetry(operation, client, auth)
    }

    private async executeWithAuthRetry<T>(operation: (client: OpenAI) => Promise<T>, client?: OpenAI, auth?: CodexAuthTokens): Promise<T> {
        const initialClient = client ?? this.createClient((await this.authManager.getAccessToken(false)).accessToken)

        try {
            return await operation(initialClient)
        } catch (error) {
            if (!isUnauthorized(error)) {
                throw error
            }

            const refreshed = await this.authManager.refreshTokens(auth)
            const refreshedClient = this.createClient(refreshed.accessToken)
            return await operation(refreshedClient)
        }
    }

    private createClient(accessToken: string): OpenAI {
        return new OpenAI({
            apiKey: accessToken,
        })
    }

    private async *generateStream(
        response: Stream<ResponseStreamEvent> & {
            _request_id?: string | null | undefined
        },
    ): AsyncGenerator<string> {
        let toolCallBuffer: {
            id?: string
            name?: string
            arguments: string
        } = { arguments: '' }
        for await (const event of response) {
            const chunk = event as OpenAIStreamChunk

            if (chunk.choices && chunk.choices[0]) {
                const choice = chunk.choices[0]

                if (choice.delta?.content) {
                    const payload = JSON.stringify({
                        type: 'text-delta',
                        delta: choice.delta.content,
                    })

                    yield `event: message\n`
                    yield `data: ${payload}\n\n`
                }

                if (choice.delta?.tool_calls && choice.delta.tool_calls.length > 0) {
                    const toolCall = choice.delta.tool_calls[0]

                    if (toolCall.function?.name) {
                        toolCallBuffer.name = toolCall.function.name
                    }

                    if (toolCall.function?.arguments) {
                        toolCallBuffer.arguments += toolCall.function.arguments
                    }

                    if (toolCall.id) {
                        toolCallBuffer.id = toolCall.id
                    }
                }

                if (choice.finish_reason === 'tool_calls' && toolCallBuffer.name) {
                    try {
                        const parsedArgs = JSON.parse(toolCallBuffer.arguments)
                        console.log(`Executing Codex tool: ${toolCallBuffer.name}`, parsedArgs)

                        const toolResult = await Helpers.executeTool({
                            name: toolCallBuffer.name as AgentToolName,
                            parameters: parsedArgs,
                        })

                        const payload = JSON.stringify({
                            type: 'tool-result',
                            toolName: toolCallBuffer.name,
                            result: toolResult,
                        })

                        yield `event: tool-result\n`
                        yield `data: ${payload}\n\n`

                        toolCallBuffer = { arguments: '' }
                    } catch (error) {
                        console.error('Tool execution error:', error)
                        const payload = JSON.stringify({
                            type: 'tool-error',
                            error: error instanceof Error ? error.message : 'Unknown error',
                        })

                        yield `event: error\n`
                        yield `data: ${payload}\n\n`
                    }
                }

                if (choice.finish_reason === 'stop' || choice.finish_reason === 'length') {
                    const payload = JSON.stringify({ type: 'completed' })
                    yield `event: meta\n`
                    yield `data: ${payload}\n\n`
                }
            }
        }
    }
}

function isUnauthorized(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
        return false
    }

    const status = (error as { status?: number; response?: { status?: number } }).status ?? (error as { status?: number; response?: { status?: number } }).response?.status
    if (status === 401 || status === 403) {
        return true
    }

    const message = error instanceof Error ? error.message : ''
    return /401|403|unauthoriz|forbidden/i.test(message)
}
