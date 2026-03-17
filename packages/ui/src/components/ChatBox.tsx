import { useRef, useState } from 'react'
import { streamAgentChat } from '../api'
import { AnySavedAgent, ChatMessage } from '@computer-use-agent/shared'
import { updateChatHistory } from '../queries'
import {Textarea, Input, Button} from '@heroui/react'

type ChatBoxProps = {
    selectedAgent?: AnySavedAgent
}

export function ChatBox({ selectedAgent }: ChatBoxProps) {
    const [message, setMessage] = useState('')
    const [output, setOutput] = useState('')
    const [isStreaming, setIsStreaming] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [chatHistory, setChatHistory] = useState<ChatMessage[]>(
        selectedAgent?.chats[selectedAgent.activeChatId || ''] || []
    )

    const abortRef = useRef<AbortController | null>(null)

    const handleSend = async () => {
        if (!message.trim()) return

        const userMessage: ChatMessage = {
            role: 'user',
            content: message,
        }

        setChatHistory((prev) => [...prev, userMessage])
        setMessage('')
        setOutput('')
        setError(null)
        setIsStreaming(true)

        const controller = new AbortController()
        abortRef.current = controller

        let fullResponse = ''

        await streamAgentChat({
            message: userMessage.content,
            chatId: selectedAgent?.activeChatId,
            signal: controller.signal,
            onTextDelta: (delta) => {
                fullResponse += delta
                setOutput(fullResponse)
            },
            onDone: () => {
                const assistantMessage: ChatMessage = {
                    role: 'assistant',
                    content: fullResponse,
                }
                setChatHistory((prev) => [...prev, assistantMessage])
                updateChatHistory([...chatHistory, userMessage, assistantMessage])
                setOutput('')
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

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            handleSend()
        }
    }

    return (
        <div className="flex flex-col h-full w-full p-6 space-y-4">
            <div className="text-center mb-2">
                <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                    Agent Chat
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                    Interact with your AI agent
                </p>
            </div>

            <div className="flex-1 overflow-y-auto border-2 border-gray-200 dark:border-gray-700 rounded-xl p-6 bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 space-y-4 min-h-[500px] shadow-inner">
                {chatHistory.length === 0 && !output && (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 space-y-3">
                        <svg className="w-16 h-16 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                        </svg>
                        <div className="text-center">
                            <p className="text-lg font-medium">No messages yet</p>
                            <p className="text-sm">Start a conversation with your AI agent!</p>
                        </div>
                    </div>
                )}
                {chatHistory.map((msg, idx) => (
                    <div
                        key={idx}
                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div
                            className={`p-4 rounded-2xl shadow-md max-w-[85%] ${
                                msg.role === 'user'
                                    ? 'bg-gradient-to-br from-blue-500 to-blue-600 text-white'
                                    : 'bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600'
                            }`}>
                            <div className={`font-semibold text-xs mb-2 ${msg.role === 'user' ? 'text-blue-100' : 'text-gray-500 dark:text-gray-400'}`}>
                                {msg.role === 'user' ? '👤 You' : '🤖 Assistant'}
                            </div>
                            <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                        </div>
                    </div>
                ))}
                {output && (
                    <div className="flex justify-start">
                        <div className="p-4 rounded-2xl shadow-md max-w-[85%] bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600">
                            <div className="font-semibold text-xs mb-2 text-gray-500 dark:text-gray-400 flex items-center gap-1">
                                <span className="animate-pulse">🤖 Assistant</span>
                                <span className="text-xs text-blue-500">typing...</span>
                            </div>
                            <div className="whitespace-pre-wrap leading-relaxed">{output}</div>
                        </div>
                    </div>
                )}
            </div>

            {error && (
                <div className="p-4 bg-red-50 dark:bg-red-900/30 border-l-4 border-red-500 text-red-800 dark:text-red-200 rounded-lg shadow-sm">
                    <div className="flex items-center gap-2">
                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                        </svg>
                        <span className="font-medium">{error}</span>
                    </div>
                </div>
            )}

            <div className="space-y-3 bg-white dark:bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700">
                <Textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyDown={handleKeyDown}
                    minRows={3}
                    maxRows={10}
                    placeholder="Type your message... (Ctrl/Cmd + Enter to send)"
                    className="w-full text-base"
                />

                <div className="flex gap-3 justify-end">
                    <Button
                        onPress={handleSend}
                        disabled={isStreaming || !message.trim()}
                        color="primary"
                        size="lg"
                        className="px-8 font-semibold">
                        {isStreaming ? 'Sending...' : 'Send Message'}
                    </Button>

                    {isStreaming && (
                        <Button
                            onPress={handleStop}
                            color="danger"
                            size="lg"
                            className="px-6 font-semibold">
                            Stop
                        </Button>
                    )}
                </div>
            </div>
        </div>
    )
}
