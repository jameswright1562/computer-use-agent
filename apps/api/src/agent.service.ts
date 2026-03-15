import { Injectable } from '@nestjs/common';
import { Agent, OpenAIAgent } from '@computer-use-agent/agent-core';
import { AgentProvider, ProviderConfigMap } from '@computer-use-agent/shared';
import { SettingsService } from './settings.service';

@Injectable()
export class AgentService {
  private agent: Agent<AgentProvider> | null = null;
  private settingsService: SettingsService;

  constructor(settingsService: SettingsService) {
    this.settingsService = settingsService;
  }

  setAgent<T extends AgentProvider>(config: ProviderConfigMap[T]) {
    const settings = this.settingsService.getSettings();
    switch (config.provider) {
      case 'openai':
        this.agent = new OpenAIAgent(config);
        break;
    }
    const agent = settings.agents.find(
      (agent) => agent.provider === config.provider,
    );
    if (agent) {
      agent.config = config;
      settings.selectedAgent = agent;
      this.settingsService.updateSettings(settings);
    }
  }

  getAgent() {
    return this.agent;
  }

  async chat(message: string) {
    if (!this.agent) {
      throw new Error('No agent configured');
    }
    return await this.agent.sendMessage(message);
  }
}
