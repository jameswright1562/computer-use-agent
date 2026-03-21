export type AgentStatus = 'idle' | 'running' | 'error'

export type AgentProvider = 'openai' | 'codex' | 'azure' | 'custom'

export type AgentLogType = 'tool' | 'assistant' | 'user' | 'system' | 'error' | 'info' | 'debug'

export interface AgentLog {
    type: AgentLogType
    message: string
    timestamp: Date
    metadata?: Record<string, unknown>
}

export type ChatRole = 'user' | 'assistant' | 'system' | 'tool'

export interface ChatMessage {
    role: ChatRole
    content: string
}

export interface Model {
    id: string
    label: string
    provider: AgentProvider
}

export interface BaseConfig {
    model: Model
}

export interface OpenAICredentials {
    apiKey: string
}

export interface CodexCredentials {
    accessToken: string
    refreshToken?: string
    accountId?: string
    source: string
    authPath?: string
    lastRefresh?: string
}

export interface AzureCredentials {
    apiKey: string
    endpoint: string
    deployment: string
}

export interface CustomCredentials {
    baseUrl: string
    apiKey?: string
}

export interface OpenAIConfig extends BaseConfig {
    provider: 'openai'
    credentials: OpenAICredentials
}

export interface CodexConfig extends BaseConfig {
    provider: 'codex'
    credentials: CodexCredentials
}

export interface AzureConfig extends BaseConfig {
    provider: 'azure'
    credentials: AzureCredentials
}

export interface CustomConfig extends BaseConfig {
    provider: 'custom'
    credentials: CustomCredentials
}

export interface ProviderConfigMap {
    openai: OpenAIConfig
    codex: CodexConfig
    azure: AzureConfig
    custom: CustomConfig
}

export type AgentConfig = ProviderConfigMap[AgentProvider]
export type SavedAgent<T extends AgentProvider> = {
    id: string
    provider: T
    models: Model[]
    chats: Record<string, ChatMessage[]>
    config: ProviderConfigMap[T]
    activeChatId?: string
}

export type AnySavedAgent = SavedAgent<'openai'> | SavedAgent<'codex'> | SavedAgent<'azure'> | SavedAgent<'custom'>

export type Settings = { selectedAgent: AnySavedAgent; agents: AnySavedAgent[]; logTypes: AgentLogType[] }
