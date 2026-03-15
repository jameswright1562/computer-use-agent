import { AZURE_MODELS, CODEX_MODELS, CUSTOM_MODELS, OPENAI_MODELS } from './constants'
import { AgentProvider, Model } from './types'

export function getDefaultModel(provider: AgentProvider): Model {
    switch (provider) {
        case 'openai':
            return OPENAI_MODELS[0]
        case 'codex':
            return CODEX_MODELS[0]
        case 'azure':
            return AZURE_MODELS[0]
        case 'custom':
            return CUSTOM_MODELS[0]
    }
}

export function getModelsForProvider(provider: AgentProvider): Model[] {
    switch (provider) {
        case 'openai':
            return OPENAI_MODELS
        case 'codex':
            return CODEX_MODELS
        case 'azure':
            return AZURE_MODELS
        case 'custom':
            return CUSTOM_MODELS
    }
}
