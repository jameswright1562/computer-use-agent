import { Injectable } from "@nestjs/common";
import { Agent, OpenAIAgent } from "@computer-use-agent/agent-core";
import { AgentProvider } from "@computer-use-agent/shared";
import { SettingsService } from "./settings.service";

@Injectable()
export class AgentService {
  private agent: Agent<AgentProvider> | null = null;
  private settingsService: SettingsService
  
  constructor(settingsService: SettingsService) {
    this.settingsService = settingsService;
  }

  setAgent(provider: AgentProvider, credentials: unknown) {
    const settings = this.settingsService.getSettings();
    const agent = settings.agents.find(agent => agent.provider === provider);
    if(agent) {
        settings.selectedAgent = agent;
        this.settingsService.updateSettings(settings);
    }
    switch(provider) {
      case "openai":
        this.agent = new OpenAIAgent(credentials as string);
        break;
    }
  }

  getAgent() {
    return this.agent;
  }

  async chat(message: string) {
    if(!this.agent) {
      throw new Error('No agent configured');
    }
    return await this.agent.sendMessage(message);
    }
}