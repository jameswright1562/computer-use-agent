import {
  DEFAULT_AGENTS,
  type AnySavedAgent,
  type ChatMessage,
  type CodexCredentials,
  type Settings,
} from '@computer-use-agent/shared';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import fs from 'fs';
import os from 'os';
import path from 'path';

type CodexAuthFile = {
  auth_mode?: string;
  OPENAI_API_KEY?: string | null;
  last_refresh?: string | null;
  tokens?: {
    access_token?: string | null;
    refresh_token?: string | null;
    account_id?: string | null;
  };
};

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly settingsFile = path.resolve(__dirname, '../settings.json');

  constructor(){
  }

  getSettings(): Settings {
    try {
      const settingsData = fs.readFileSync(this.settingsFile, 'utf8');
      const parsed = JSON.parse(settingsData) as Settings;
      return this.normalizeSettings(parsed);
    } catch {
      // If the file doesn't exist, return default settings
      const defaultSettings: Settings = {
        logTypes: [],
        selectedAgent: cloneAgent(DEFAULT_AGENTS[0]),
        agents: DEFAULT_AGENTS.map((agent) => cloneAgent(agent)),
      };
      const normalized = this.normalizeSettings(defaultSettings);
      this.updateSettings(normalized);
      return normalized;
    }
  }

  async updateSettings(newSettings: Settings): Promise<Settings> {
    const normalized = this.normalizeSettings(newSettings);
    fs.writeFileSync(
      this.settingsFile,
      JSON.stringify(normalized, null, 2),
      'utf8',
    );
    return normalized;
  }

  getSelectedAgentChatHistory(chatId: string): ChatMessage[] {
    const settings = this.getSettings();
    return [...(settings.selectedAgent.chats[chatId] ?? [])];
  }

  async appendSelectedAgentChatTurn(input: {
    chatId: string;
    userMessage: string;
    assistantMessage: string;
  }): Promise<Settings> {
    const settings = this.getSettings();
    const selected = settings.selectedAgent;
    const existing = selected.chats[input.chatId] ?? [];

    const nextMessages = [
      ...existing,
      { role: 'user', content: input.userMessage } as ChatMessage,
      { role: 'assistant', content: input.assistantMessage } as ChatMessage,
    ];

    const deduped = dedupeChatMessages(nextMessages);

    const updatedSelected: AnySavedAgent = {
      ...selected,
      activeChatId: input.chatId,
      chats: {
        ...selected.chats,
        [input.chatId]: deduped,
      },
    };

    const updated: Settings = {
      ...settings,
      selectedAgent: updatedSelected,
      agents: settings.agents.map((agent) =>
        agent.id === updatedSelected.id ? updatedSelected : agent,
      ),
    };

    return this.updateSettings(updated);
  }

  async refreshCodexToken(): Promise<Settings> {
    const settings = this.getSettings();
    const codexAgent = settings.agents.find((agent) => agent.provider === 'codex');

    if (!codexAgent || codexAgent.provider !== 'codex') {
      throw new BadRequestException('Codex provider is not configured.');
    }

    const authPath =
      codexAgent.config.credentials.authPath ?? this.getCodexAuthCandidates()[0];
    const auth = this.readCodexAuthByPath(authPath);

    if (!auth?.refreshToken) {
      throw new BadRequestException(
        `No Codex refresh token found at ${authPath}.`,
      );
    }

    const refreshed = await refreshCodexAccessToken(auth.refreshToken);
    const refreshedAt = new Date().toISOString();
    const nextAuthFile: CodexAuthFile = {
      auth_mode: 'chatgpt',
      OPENAI_API_KEY: null,
      tokens: {
        access_token: refreshed.accessToken,
        refresh_token: refreshed.refreshToken,
        account_id: auth.accountId ?? refreshed.accountId ?? null,
      },
      last_refresh: refreshedAt,
    };

    fs.mkdirSync(path.dirname(authPath), { recursive: true });
    fs.writeFileSync(authPath, `${JSON.stringify(nextAuthFile, null, 2)}\n`, 'utf8');

    const updatedSettings: Settings = {
      ...settings,
      agents: settings.agents.map((agent) => {
        if (agent.provider !== 'codex') {
          return agent;
        }

        return {
          ...agent,
          config: {
            ...agent.config,
            credentials: {
              ...agent.config.credentials,
              accessToken: refreshed.accessToken,
              refreshToken: refreshed.refreshToken,
              accountId: auth.accountId ?? refreshed.accountId,
              source: 'chatgpt',
              authPath,
              lastRefresh: refreshedAt,
            },
          },
        };
      }),
    };

    const refreshedCodex = updatedSettings.agents.find(
      (agent) => agent.provider === 'codex',
    );

    if (refreshedCodex) {
      updatedSettings.selectedAgent =
        settings.selectedAgent.provider === 'codex'
          ? refreshedCodex
          : settings.selectedAgent;
    }

    return this.updateSettings(updatedSettings);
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

    for (const defaultAgent of DEFAULT_AGENTS) {
      if (!agentsByProvider.has(defaultAgent.provider)) {
        agentsByProvider.set(defaultAgent.provider, cloneAgent(defaultAgent));
      }
    }

    const agents = this.applyCodexAuthDefaults(
      Array.from(agentsByProvider.values()),
    );

    const requestedSelection =
      agents.find((agent) => agent.id === settings.selectedAgent.id) ??
      agents.find((agent) => agent.provider === settings.selectedAgent.provider);

    const codexAgent = agents.find((agent) => agent.provider === 'codex');
    const selectedAgent =
      shouldPreferCodex(requestedSelection, codexAgent)
        ? codexAgent!
        : requestedSelection ?? codexAgent ?? agents[0] ?? cloneAgent(DEFAULT_AGENTS[0]);

    if (!agents.some((agent) => agent.id === selectedAgent.id)) {
      agents.push(cloneAgent(selectedAgent));
    }

    return {
      ...settings,
      agents,
      selectedAgent,
    };
  }

  private applyCodexAuthDefaults(agents: AnySavedAgent[]): AnySavedAgent[] {
    const codexAuth = this.readCodexAuth();
    if (!codexAuth) {
      return agents;
    }

    return agents.map((agent) => {
      if (agent.provider !== 'codex') {
        return agent;
      }

      const credentials = agent.config.credentials as CodexCredentials;

      return {
        ...agent,
        config: {
          ...agent.config,
          credentials: {
            ...credentials,
            accessToken:
              firstNonEmpty(credentials.accessToken, codexAuth.accessToken) ?? '',
            refreshToken: firstNonEmpty(
              credentials.refreshToken,
              codexAuth.refreshToken,
            ),
            accountId: firstNonEmpty(credentials.accountId, codexAuth.accountId),
            source: firstNonEmpty(credentials.source, codexAuth.source) ?? 'auth.json',
            authPath: firstNonEmpty(credentials.authPath, codexAuth.authPath),
            lastRefresh: firstNonEmpty(
              credentials.lastRefresh,
              codexAuth.lastRefresh,
            ),
          },
        },
      };
    });
  }

  private readCodexAuth(): {
    accessToken: string;
    refreshToken?: string;
    accountId?: string;
    source: string;
    authPath: string;
    lastRefresh?: string;
  } | null {
    for (const authPath of this.getCodexAuthCandidates()) {
      try {
        const parsed = this.readCodexAuthByPath(authPath);
        if (!parsed) {
          continue;
        }

        return parsed;
      } catch (error) {
        this.logger.warn(
          `Failed to read Codex auth at ${authPath}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    return null;
  }

  private readCodexAuthByPath(authPath: string): {
    accessToken: string;
    refreshToken?: string;
    accountId?: string;
    source: string;
    authPath: string;
    lastRefresh?: string;
  } | null {
    if (!fs.existsSync(authPath)) {
      return null;
    }

    const raw = fs.readFileSync(authPath, 'utf8');
    const parsed = JSON.parse(raw) as CodexAuthFile;
    const accessToken = parsed.tokens?.access_token?.trim();
    if (!accessToken) {
      return null;
    }

    return {
      accessToken,
      refreshToken: parsed.tokens?.refresh_token?.trim() || undefined,
      accountId: parsed.tokens?.account_id?.trim() || undefined,
      source: parsed.auth_mode ?? 'auth.json',
      authPath,
      lastRefresh: parsed.last_refresh?.trim() || undefined,
    };
  }

  private getCodexAuthCandidates(): string[] {
    const homeDir = process.env.USERPROFILE ?? os.homedir();

    return [
      path.join(homeDir, '.codex', 'auth.json'),
      'C:\\users\\james.codex\\auth.json',
    ];
  }
}

async function refreshCodexAccessToken(refreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string;
  accountId?: string;
}> {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: 'app_EMoamEEZ73f0CkXaXp7hrann',
    refresh_token: refreshToken,
  });

  const response = await fetch('https://auth.openai.com/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => '');
    throw new BadRequestException(
      `Codex token refresh failed (${response.status}): ${details || response.statusText}`,
    );
  }

  const payload = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    account_id?: string;
  };

  if (!payload.access_token) {
    throw new BadRequestException(
      'Codex token refresh response did not include an access token.',
    );
  }

  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? refreshToken,
    accountId: payload.account_id,
  };
}

function dedupeChatMessages(messages: ChatMessage[]): ChatMessage[] {
  const deduped: ChatMessage[] = [];

  for (const message of messages) {
    const last = deduped[deduped.length - 1];
    if (last && last.role === message.role && last.content === message.content) {
      continue;
    }
    deduped.push(message);
  }

  return deduped;
}

function firstNonEmpty(...values: Array<string | undefined | null>): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) {
      return value;
    }
  }

  return undefined;
}

function shouldPreferCodex(
  currentSelection: AnySavedAgent | undefined,
  codexAgent: AnySavedAgent | undefined,
): boolean {
  if (!codexAgent || codexAgent.provider !== 'codex') {
    return false;
  }

  const codexToken = codexAgent.config.credentials.accessToken?.trim();
  if (!codexToken) {
    return false;
  }

  if (!currentSelection) {
    return true;
  }

  if (currentSelection.provider !== 'openai') {
    return false;
  }

  const openaiKey = currentSelection.config.credentials.apiKey?.trim();
  return !openaiKey;
}

function cloneAgent<T extends AnySavedAgent>(agent: T): T {
  return {
    ...agent,
    chats: Object.fromEntries(
      Object.entries(agent.chats).map(([chatId, messages]) => [
        chatId,
        [...messages],
      ]),
    ),
    config: {
      ...agent.config,
      model: {
        ...agent.config.model,
      },
      credentials: {
        ...agent.config.credentials,
      },
    },
  } as T;
}
