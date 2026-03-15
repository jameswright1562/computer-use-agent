import { SavedAgent, type Settings } from '@computer-use-agent/shared';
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
      const agent: SavedAgent<'openai'> = {
        chats: {},
        id: 'default-agent',
        provider: 'openai',
        config: {
          provider: 'openai',
          model: {
            id: 'gpt-4',
            label: 'GPT-4',
            provider: 'openai',
          },
          credentials: {
            apiKey: '',
          },
        },
      };
      const defaultSettings: Settings = {
        logTypes: [],
        selectedAgent: agent,
        agents: [agent],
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
