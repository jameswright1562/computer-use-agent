import { ChatMessage } from "@computer-use-agent/shared";
import { getSettings, updateSettings } from "../api";

export async function updateChatHistory(chatMessages: ChatMessage[]) {
    await getSettings().then((s) => {
        const activeChatId = s.selectedAgent.activeChatId;
        if(!activeChatId)
            return;
        let existing = s.selectedAgent.chats[activeChatId]
        if(existing) {
            existing = [...existing, ...chatMessages]
            s.selectedAgent.chats[activeChatId] = existing;
        }
        else
            s.selectedAgent.chats[activeChatId] = chatMessages
        return updateSettings(s);
    })
}