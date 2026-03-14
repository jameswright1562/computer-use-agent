import { Body, Controller, Get, Post } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { type Settings } from '@computer-use-agent/shared';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Post()
  updateSettings(@Body() newSettings: Settings) {
    return this.settingsService.updateSettings(newSettings);
  }
}
