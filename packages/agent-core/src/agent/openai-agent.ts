import OpenAI from 'openai'
import { Readable } from 'node:stream'
import type { Agent } from '../types'
import { AgentToolName, ChatMessage, type Model, OpenAIConfig, TOOL_DEFINITIONS } from '@computer-use-agent/shared'
import { Helpers } from '../tools/helpers'

export class OpenAIAgent implements Agent<'openai'> {
    type = 'openai' as const

    defaultModels?: Model[] = [
        {
            id: 'gpt-5.4',
            label: 'GPT-5.4',
            provider: 'openai',
        },
    ]

    private client: OpenAI
    private config: OpenAIConfig

    constructor(config: OpenAIConfig) {
        this.config = config
        this.client = new OpenAI({
            apiKey: this.config.credentials.apiKey,
        })
    }

    getConfig(): OpenAIConfig {
        return this.config
    }

    setConfig(config: OpenAIConfig): void {
        this.config = config
    }

    async getModels(): Promise<Model[]> {
        try {
            const response = await this.client.models.list()

            return response.data.map((model) => ({
                id: model.id,
                label: model.id,
                provider: 'openai' as const,
            }))
        } catch (error) {
            console.error('Error fetching models from OpenAI:', error)
            return this.defaultModels ?? []
        }
    }



    async sendMessage(message: string, modelId?: string, chatId?: string, history?: ChatMessage[]): Promise<Readable> {
        void history
        const response = await this.client.responses.create({
            model: modelId || this.defaultModels?.[0]?.id || 'gpt-5.4',
            input: message,
            stream: true,
            parallel_tool_calls: true,
            conversation: chatId,
            tools: Object.values(TOOL_DEFINITIONS).map((tool) => ({
                type: 'function' as const,
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters.toJSONSchema(),
                strict: true,
            })),
        })

        async function* generate(): AsyncGenerator<string> {
            let toolCallBuffer: { id?: string; name?: string; arguments: string } = { arguments: '' }

            for await (const event of response) {
                if (event.type === 'response.output_text.delta') {
                    const payload = JSON.stringify({
                        type: 'text-delta',
                        delta: event.delta,
                    })

                    yield `event: message\n`
                    yield `data: ${payload}\n\n`
                }

                if (event.type === 'response.function_call_arguments.delta') {
                    // Accumulate tool call arguments
                    toolCallBuffer.arguments += event.delta

                    const payload = JSON.stringify({
                        type: 'tool-call-delta',
                        delta: event.delta,
                    })

                    yield `event: tool-call\n`
                    yield `data: ${payload}\n\n`
                }

                if (event.type === 'response.function_call_arguments.done') {
                    try {
                        // Parse complete arguments and execute tool
                        const parsedArgs = JSON.parse(toolCallBuffer.arguments)
                        const toolName = event.name

                        console.log(`Executing tool: ${toolName}`, parsedArgs)

                        const toolResult = await Helpers.executeTool({
                            name: toolName as AgentToolName,
                            parameters: parsedArgs,
                        })

                        const payload = JSON.stringify({
                            type: 'tool-result',
                            toolName,
                            result: toolResult,
                        })

                        yield `event: tool-result\n`
                        yield `data: ${payload}\n\n`

                        // Reset buffer for next tool call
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

                if (event.type === 'response.completed') {
                    const payload = JSON.stringify({ type: 'completed' })

                    yield `event: meta\n`
                    yield `data: ${payload}\n\n`
                }

                if (event.type === 'response.failed') {
                    const payload = JSON.stringify({
                        type: 'failed',
                        error: event.response?.error ?? null,
                    })

                    yield `event: error\n`
                    yield `data: ${payload}\n\n`
                }
            }
        }

        return Readable.from(generate())
    }
}
