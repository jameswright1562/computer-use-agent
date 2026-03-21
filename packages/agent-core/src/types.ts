import { ChatMessage, Model, type AgentProvider, type ProviderConfigMap } from '@computer-use-agent/shared'
import { Readable } from 'node:stream'

export interface Agent<T extends AgentProvider> {
    type: T
    defaultModels?: Model[]
    getModels(): Promise<Model[]>
    sendMessage(message: string, modelId?: string, chatId?: string, history?: ChatMessage[]): Promise<Readable>
    getConfig(): ProviderConfigMap[T]
    setConfig(config: ProviderConfigMap[T]): void
}
