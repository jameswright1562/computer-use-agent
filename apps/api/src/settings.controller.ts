import { Body, Controller, Get, Post } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { type Settings } from '@computer-use-agent/shared';
import { AgentService } from './agent.service';

@Controller('settings')
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly agentService: AgentService,
  ) {}

  @Get()
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Post()
  async updateSettings(@Body() newSettings: Settings) {
    const settings = await this.agentService.setAgent(newSettings.selectedAgent.config);
    const updated = await this.settingsService.updateSettings(settings);
    return updated;
  }

  @Post('/codex/refresh-token')
  async refreshCodexToken() {
    const updated = await this.settingsService.refreshCodexToken();
    this.agentService.setAgent(updated.selectedAgent.config);
    return updated;
  }
}
