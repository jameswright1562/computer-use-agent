import type {
    AgentLogType,
    AnySavedAgent,
    AzureConfig,
    CodexConfig,
    CustomConfig,
    Model,
    OpenAIConfig,
} from './types'

export const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/'
export const DEFAULT_COMPATIBLE_BASE_URL = 'https://api.x.ai/v1'
export const MODEL_DISCOVERY_TIMEOUT_MS = 15000
export const MODEL_DISCOVERY_EXCLUDE_PATTERNS = [
    /embedding/i,
    /rerank/i,
    /moderation/i,
    /whisper/i,
    /tts/i,
    /speech/i,
    /transcri/i,
    /dall-e/i,
    /^gpt-image-/i,
]

export const KEY_CODES: Record<string, number> = {
    ALT: 0x12,
    BACKSPACE: 0x08,
    CTRL: 0x11,
    DELETE: 0x2e,
    DEL: 0x2e,
    DOWN: 0x28,
    END: 0x23,
    ENTER: 0x0d,
    ESC: 0x1b,
    ESCAPE: 0x1b,
    F1: 0x70,
    F2: 0x71,
    F3: 0x72,
    F4: 0x73,
    F5: 0x74,
    F6: 0x75,
    F7: 0x76,
    F8: 0x77,
    F9: 0x78,
    F10: 0x79,
    F11: 0x7a,
    F12: 0x7b,
    HOME: 0x24,
    LEFT: 0x25,
    PAGEDOWN: 0x22,
    PAGEUP: 0x21,
    RIGHT: 0x27,
    SHIFT: 0x10,
    SPACE: 0x20,
    TAB: 0x09,
    UP: 0x26,
    WIN: 0x5b,
    WINDOWS: 0x5b,
}

for (let code = 0x30; code <= 0x39; code += 1) {
    KEY_CODES[String.fromCharCode(code)] = code
}

for (let code = 0x41; code <= 0x5a; code += 1) {
    KEY_CODES[String.fromCharCode(code)] = code
}

export const OPENAI_MODELS: Model[] = [
    { id: 'gpt-5.4', label: 'GPT-5.4', provider: 'openai' },
    { id: 'gpt-5.4-mini', label: 'GPT-5.4 Mini', provider: 'openai' },
]

export const CODEX_MODELS: Model[] = [{ id: 'gpt-5.4', label: 'GPT-5.4', provider: 'codex'  }, {id: 'gpt-5.3-codex', label: 'GPT-5.3', provider: 'codex'}]

export const AZURE_MODELS: Model[] = [{ id: 'azure-gpt-4.1', label: 'Azure GPT-4.1', provider: 'azure' }]

export const CUSTOM_MODELS: Model[] = [{ id: 'custom-model', label: 'Custom Model', provider: 'custom' }]

export const ALL_LOG_TYPES: AgentLogType[] = ['tool', 'assistant', 'user', 'system', 'error', 'info', 'debug']

const defaultOpenAIConfig: OpenAIConfig = {
    provider: 'openai',
    model: OPENAI_MODELS[0],
    credentials: { apiKey: '' },
}

const defaultCodexConfig: CodexConfig = {
    provider: 'codex',
    model: CODEX_MODELS[0],
    credentials: { accessToken: '', source: 'auth.json' },
}

const defaultAzureConfig: AzureConfig = {
    provider: 'azure',
    model: AZURE_MODELS[0],
    credentials: { apiKey: '', endpoint: '', deployment: '' },
}

const defaultCustomConfig: CustomConfig = {
    provider: 'custom',
    model: CUSTOM_MODELS[0],
    credentials: { baseUrl: '' },
}

export const DEFAULT_AGENTS: AnySavedAgent[] = [
    { id: 'default-codex', provider: 'codex', chats: {}, config: defaultCodexConfig, models: CODEX_MODELS },
    { id: 'default-openai', provider: 'openai', chats: {}, config: defaultOpenAIConfig, models: OPENAI_MODELS },
    { id: 'default-azure', provider: 'azure', chats: {}, config: defaultAzureConfig, models: AZURE_MODELS },
    { id: 'default-custom', provider: 'custom', chats: {}, config: defaultCustomConfig, models: CUSTOM_MODELS },
]
