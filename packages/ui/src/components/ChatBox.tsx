import { useRef, useState } from 'react'
import { streamAgentChat } from '../api'
import { AnySavedAgent, ChatMessage } from '@computer-use-agent/shared'
import { updateChatHistory } from '../queries'

type ChatBoxProps = {
    selectedAgent?: AnySavedAgent
}

export function ChatBox({ selectedAgent }: ChatBoxProps) {
    const [message, setMessage] = useState('')
    const [output, setOutput] = useState('')
    const [isStreaming, setIsStreaming] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const [chatHistory, setChatHistory] = useState<ChatMessage[]>(selectedAgent?.chats[selectedAgent.activeChatId || ''] || [])

    const abortRef = useRef<AbortController | null>(null)

    const handleSend = async () => {
        setOutput('')
        setError(null)
        setIsStreaming(true)

        const controller = new AbortController()
        abortRef.current = controller

        await streamAgentChat({
            message,
            chatId: selectedAgent?.activeChatId,
            signal: controller.signal,
            onTextDelta: (delta) => {
                setOutput((prev) => prev + delta)
                setChatHistory((prev) => [...prev, delta])
                updateChatHistory(chatHistory)
            },
            onDone: () => {
                setIsStreaming(false)
                abortRef.current = null
            },
            onError: (err) => {
                setError(err.message)
                setIsStreaming(false)
                abortRef.current = null
            },
        })
    }

    const handleStop = () => {
        abortRef.current?.abort()
        setIsStreaming(false)
    }

    return (
        <div style={{ padding: 16 }}>
            <h2>Agent Chat</h2>

            <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                style={{ width: '100%', marginBottom: 12 }}
                placeholder='Type your message'
            />

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <button
                    onClick={handleSend}
                    disabled={isStreaming || !message.trim()}
                >
                    Send
                </button>

                <button
                    onClick={handleStop}
                    disabled={!isStreaming}
                >
                    Stop
                </button>
            </div>

            {error && <div style={{ color: 'red', marginBottom: 12 }}>{error}</div>}
            {chatHistory.length > 0 &&
                chatHistory.map((msg, idx) => (
                    <div
                        key={idx}
                        style={{ marginBottom: 8 }}
                    >
                        <strong>{msg.role}:</strong> {msg.content}
                    </div>
                ))}
            <div
                style={{
                    whiteSpace: 'pre-wrap',
                    border: '1px solid #ccc',
                    padding: 12,
                    minHeight: 120,
                    borderRadius: 8,
                }}
            >
                {output || 'No response yet'}
            </div>
        </div>
    )
}
