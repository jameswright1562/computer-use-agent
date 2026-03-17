import { DEFAULT_AGENTS, type Settings } from '@computer-use-agent/shared';
import { Injectable } from '@nestjs/common';
import fs from 'fs';
import path from 'path';

@Injectable()
export class SettingsService {
  private readonly settingsFile = path.resolve(__dirname, '../settings.json');

  getSettings(): Settings {
    try {
      const settingsData = fs.readFileSync(this.settingsFile, 'utf8');
      const parsed = JSON.parse(settingsData) as Settings;
      return parsed;
    } catch {
      // If the file doesn't exist, return default settings
      const defaultSettings: Settings = {
        logTypes: [],
        selectedAgent: DEFAULT_AGENTS[0],
        agents: [...DEFAULT_AGENTS],
      };
      this.updateSettings(defaultSettings);
      return defaultSettings;
    }
  }

  updateSettings(newSettings: Settings): Settings {
    fs.writeFileSync(
      this.settingsFile,
      JSON.stringify(newSettings, null, 2),
      'utf8',
    );
    return newSettings;
  }
}
