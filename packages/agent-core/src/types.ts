import { Model, type AgentProvider } from "@computer-use-agent/shared";
import { Readable } from "node:stream";

export interface Agent<T extends AgentProvider> {
    type: T;
    defaultModels?: Model[];
    getModels(): Promise<Model[]>;
    sendMessage(message: string, modelId?: string, chatId?: string): Promise<Readable>;
    getCredentials?(): unknown;
}