import { Settings } from '@computer-use-agent/shared';
import { Injectable } from '@nestjs/common';
import fs from 'fs';

@Injectable()
export class SettingsService {
  getSettings() {
    const settingsFile = './settings.json';
    try{
      const settingsData = fs.readFileSync(settingsFile, 'utf8');
      return settingsData ? JSON.parse(settingsData) : null;
    } catch {
      // If the file doesn't exist, return default settings
      const defaultSettings: Settings = {
        logTypes: [],
        selectedAgent: {
          chats: [],
          id: 'default-agent',
          name: 'Default Agent',
          model: {
            id: 'gpt-4',
            label: 'GPT-4',
            provider: 'openai',
          },
          provider: 'openai',
    
        },
        agents: [],
      };
      this.updateSettings(defaultSettings);
      return defaultSettings;
    }
  }

  updateSettings(newSettings: Settings) {
    const settingsFile = './settings.json';
    fs.writeFileSync(settingsFile, JSON.stringify(newSettings, null, 2), 'utf8');
  }
}
