export type AgentStatus = 'idle' | 'running' | 'error';

export type AgentProvider = 'openai' | 'codex' | 'azure' | 'custom';

export type AgentLogTypes = 'tool' | 'assistant' | 'user' | 'system';

export type LogType = AgentLogTypes & 'error' & 'info' & 'debug';

export interface AgentLog {
  type: LogType;
  message: string;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

export type SavedAgent = {
    id: string;
    name: string;
    provider: AgentProvider;
    model: Model;
    chats: ChatMessage[];
}

export type Model = {
    id: string;
    label: string;
    provider: AgentProvider;
}

export type ChatMessage = {
    role: 'user' | 'assistant' | 'system';
    content: string;
}

export type Settings = {
    selectedAgent: SavedAgent;
    agents: SavedAgent[];
    logTypes: LogType[];
};