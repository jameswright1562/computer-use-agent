import { DEFAULT_AGENTS, type AnySavedAgent, type Settings } from '@computer-use-agent/shared';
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
      return this.normalizeSettings(parsed);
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
    const normalized = this.normalizeSettings(newSettings);
    fs.writeFileSync(
      this.settingsFile,
      JSON.stringify(normalized, null, 2),
      'utf8',
    );
    return normalized;
  }

  private normalizeSettings(settings: Settings): Settings {
    const agentsByProvider = new Map<string, AnySavedAgent>();

    for (const agent of settings.agents) {
      if (!agentsByProvider.has(agent.provider)) {
        agentsByProvider.set(agent.provider, cloneAgent(agent));
      }
    }

    if (!agentsByProvider.has(settings.selectedAgent.provider)) {
      agentsByProvider.set(
        settings.selectedAgent.provider,
        cloneAgent(settings.selectedAgent),
      );
    }

    const agents = Array.from(agentsByProvider.values());
    const selectedAgent =
      agents.find((agent) => agent.id === settings.selectedAgent.id) ??
      agents.find((agent) => agent.provider === settings.selectedAgent.provider) ??
      agents[0] ??
      DEFAULT_AGENTS[0];

    if (!agents.some((agent) => agent.id === selectedAgent.id)) {
      agents.push(cloneAgent(selectedAgent));
    }

    return {
      ...settings,
      agents,
      selectedAgent,
    };
  }
}

function cloneAgent(agent: AnySavedAgent): AnySavedAgent {
  return {
    ...agent,
    chats: Object.fromEntries(
      Object.entries(agent.chats).map(([chatId, messages]) => [chatId, [...messages]]),
    ),
    config: {
      ...agent.config,
      model: {
        ...agent.config.model,
      },
    } as AnySavedAgent['config'],
  };
}
