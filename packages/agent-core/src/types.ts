import { Model, type AgentProvider } from "@computer-use-agent/shared";

export interface Agent<T = AgentProvider> {
    type: T;
    defaultModels?: Model[];
    getModels(): Promise<Model[]>;
    sendMessage(message: string, modelId?: string): Promise<string>;
    getCredentials?(): unknown;
}