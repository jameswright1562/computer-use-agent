import { AnySavedAgent, ChatMessage, Settings } from '@computer-use-agent/shared'
import { getSettings, updateSettings } from '../api'

type PersistChatStateInput = {
    selectedAgent?: AnySavedAgent
    activeChatId: string
    chats: Record<string, ChatMessage[]>
}

export async function persistChatState({ selectedAgent, activeChatId, chats }: PersistChatStateInput) {
    if (!selectedAgent) return

    await updateChatState({
        agentId: selectedAgent.id,
        provider: selectedAgent.provider,
        activeChatId,
        chats,
    })
}
