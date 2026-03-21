import { Injectable } from '@nestjs/common';
import { Agent, CodexAgent, OpenAIAgent, OpenAPIAgent } from '@computer-use-agent/agent-core';
import { AgentProvider, ProviderConfigMap } from '@computer-use-agent/shared';
import { SettingsService } from './settings.service';

@Injectable()
export class AgentService {
  private agent: Agent<AgentProvider> | null = null;
  private settingsService: SettingsService;

  constructor(settingsService: SettingsService) {
    this.settingsService = settingsService;
    const settings = this.settingsService.getSettings();
    this.setAgent(settings.selectedAgent.config);
  }

  async setAgent<T extends AgentProvider>(config: ProviderConfigMap[T]) {
    const settings = this.settingsService.getSettings();
    switch (config.provider) {
      case 'openai':
        this.agent = new OpenAIAgent(config);
        break;
      case 'codex':
        this.agent = new CodexAgent(config);
        break;
      case 'custom':
        this.agent = new OpenAPIAgent(config);
        break;
      default:
        this.agent = null;
        throw new Error(`Unsupported agent provider: ${config.provider}`);
    }
    const agent = settings.agents.find(
      (agent) => agent.provider === config.provider,
    );
    if (agent) {
      agent.config = config;
      agent.models = await this.agent.getModels();
      settings.selectedAgent = agent;
    }
    return settings;
  }

  getAgent() {
    return this.agent;
  }

  async chat(message: string) {
    if (!this.agent) {
      throw new Error('No agent configured');
    }
    return await this.agent.sendMessage(message, undefined,  );
  }
}
