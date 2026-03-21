import { Readable } from 'node:stream'
import type { Agent } from '../types'
import { ChatMessage, type Model, CustomConfig, TOOL_DEFINITIONS } from '@computer-use-agent/shared'
import { Helpers } from '../tools/helpers'

interface OpenAPIMessage {
    role: 'user' | 'assistant' | 'system'
    content: string
}

interface OpenAPITool {
    type: 'function'
    function: {
        name: string
        description: string
        parameters: any
    }
}

interface OpenAPIRequest {
    model: string
    messages: OpenAPIMessage[]
    tools?: OpenAPITool[]
    stream?: boolean
}

interface OpenAPIStreamChunk {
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

/**
 * OpenAPI-compatible agent that works with any OpenAI-compatible API endpoint
 * Supports standard OpenAPI chat completion format with streaming and tool calling
 */
export class OpenAPIAgent implements Agent<'custom'> {
    type = 'custom' as const
    private config: CustomConfig
    private conversationHistory: Map<string, OpenAPIMessage[]> = new Map()

    defaultModels?: Model[] = [
        {
            id: 'gpt-4',
            label: 'GPT-4',
            provider: 'custom',
        },
    ]

    constructor(config: CustomConfig) {
        this.config = config
    }

    getConfig(): CustomConfig {
        return this.config
    }

    setConfig(config: CustomConfig): void {
        this.config = config
    }

    async getModels(): Promise<Model[]> {
        try {
            const url = new URL('/v1/models', this.config.credentials.baseUrl)
            const headers: HeadersInit = {
                'Content-Type': 'application/json',
            }

            if (this.config.credentials.apiKey) {
                headers['Authorization'] = `Bearer ${this.config.credentials.apiKey}`
            }

            const response = await fetch(url.toString(), { headers })

            if (!response.ok) {
                console.error('Failed to fetch models:', response.statusText)
                return this.defaultModels ?? []
            }

            const data = await response.json()

            if (data.data && Array.isArray(data.data)) {
                return data.data.map((model: any) => ({
                    id: model.id,
                    label: model.id,
                    provider: 'custom' as const,
                }))
            }

            return this.defaultModels ?? []
        } catch (error) {
            console.error('Error fetching models:', error)
            return this.defaultModels ?? []
        }
    }

    async sendMessage(message: string, modelId?: string, chatId?: string, chatHistory?: ChatMessage[]): Promise<Readable> {
        void chatHistory
        const conversationId = chatId || 'default'

        // Get or initialize conversation history
        if (!this.conversationHistory.has(conversationId)) {
            this.conversationHistory.set(conversationId, [])
        }

        const conversation = this.conversationHistory.get(conversationId)!
        conversation.push({
            role: 'user',
            content: message,
        })

        const requestBody: OpenAPIRequest = {
            model: modelId || this.config.model.id,
            messages: [...conversation],
            stream: true,
            tools: Object.values(TOOL_DEFINITIONS).map((tool) => ({
                type: 'function' as const,
                function: {
                    name: tool.name,
                    description: tool.description,
                    parameters: tool.parameters.toJSONSchema(),
                },
            })),
        }

        const url = new URL('/v1/chat/completions', this.config.credentials.baseUrl)
        const headers: HeadersInit = {
            'Content-Type': 'application/json',
        }

        if (this.config.credentials.apiKey) {
            headers['Authorization'] = `Bearer ${this.config.credentials.apiKey}`
        }

        const response = await fetch(url.toString(), {
            method: 'POST',
            headers,
            body: JSON.stringify(requestBody),
        })

        if (!response.ok) {
            throw new Error(`OpenAPI request failed: ${response.statusText}`)
        }

        if (!response.body) {
            throw new Error('Response body is null')
        }

        return Readable.from(this.processStream(response.body, conversationId))
    }

    private async *processStream(
        body: ReadableStream<Uint8Array>,
        conversationId: string
    ): AsyncGenerator<string> {
        const reader = body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let assistantMessage = ''
        let toolCallBuffer: {
            id?: string
            name?: string
            arguments: string
        } = { arguments: '' }

        try {
            while (true) {
                const { done, value } = await reader.read()
                if (done) break

                buffer += decoder.decode(value, { stream: true })
                const lines = buffer.split('\n')
                buffer = lines.pop() || ''

                for (const line of lines) {
                    const trimmed = line.trim()
                    if (!trimmed || trimmed === 'data: [DONE]') continue
                    if (!trimmed.startsWith('data: ')) continue

                    try {
                        const jsonStr = trimmed.slice(6)
                        const chunk: OpenAPIStreamChunk = JSON.parse(jsonStr)

                        if (chunk.choices && chunk.choices[0]) {
                            const choice = chunk.choices[0]

                            // Handle text content
                            if (choice.delta?.content) {
                                assistantMessage += choice.delta.content
                                const payload = JSON.stringify({
                                    type: 'text-delta',
                                    delta: choice.delta.content,
                                })

                                yield `event: message\n`
                                yield `data: ${payload}\n\n`
                            }

                            // Handle tool calls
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

                            // Handle completion with tool execution
                            if (choice.finish_reason === 'tool_calls' && toolCallBuffer.name) {
                                try {
                                    const parsedArgs = JSON.parse(toolCallBuffer.arguments)
                                    console.log(`Executing tool: ${toolCallBuffer.name}`, parsedArgs)

                                    const toolResult = await Helpers.executeTool({
                                        name: toolCallBuffer.name as any,
                                        parameters: parsedArgs,
                                    })

                                    const payload = JSON.stringify({
                                        type: 'tool-result',
                                        toolName: toolCallBuffer.name,
                                        result: toolResult,
                                    })

                                    yield `event: tool-result\n`
                                    yield `data: ${payload}\n\n`

                                    // Reset tool buffer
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

                            // Handle normal completion
                            if (choice.finish_reason === 'stop' || choice.finish_reason === 'length') {
                                // Save assistant message to history
                                if (assistantMessage) {
                                    const history = this.conversationHistory.get(conversationId)
                                    history?.push({
                                        role: 'assistant',
                                        content: assistantMessage,
                                    })
                                }

                                const payload = JSON.stringify({ type: 'completed' })
                                yield `event: meta\n`
                                yield `data: ${payload}\n\n`
                            }
                        }
                    } catch (e) {
                        console.error('Error parsing SSE chunk:', e)
                    }
                }
            }
        } finally {
            reader.releaseLock()
        }
    }
}
