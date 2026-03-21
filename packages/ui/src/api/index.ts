import { AgentToolName, Settings, ToolOutput } from '@computer-use-agent/shared'

export type ToolCallMessage = {
    type: 'tool-call-delta'
    delta: string
    toolName?: AgentToolName
    itemId?: string
}

export type ToolResultMessage = {
    type: 'tool-result'
    toolName: string
    result: ToolOutput
}

export type StreamAgentChatOptions = {
    message: string
    chatId?: string
    onTextDelta?: (delta: string) => void
    onToolCall?: (toolCall: ToolCallMessage) => void
    onToolResult?: (toolResult: ToolResultMessage) => void
    onEvent?: (eventName: string, data: unknown) => void
    onDone?: () => void
    onError?: (error: Error) => void
    signal?: AbortSignal
}

export async function streamAgentChat({
    message,
    onTextDelta,
    onEvent,
    onDone,
    onError,
    onToolCall,
    onToolResult,
    chatId,
    signal,
}: StreamAgentChatOptions): Promise<void> {
    try {
        const response = await fetch('/agent/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'text/event-stream',
            },
            body: JSON.stringify({ message, chatId }),
            signal,
        })

        if (!response.ok) {
            const responseText = await response.text()
            let details = responseText

            try {
                const parsed = JSON.parse(responseText) as { message?: unknown }
                if (typeof parsed.message === 'string') {
                    details = parsed.message
                } else if (parsed.message) {
                    details = JSON.stringify(parsed.message)
                }
            } catch {
                // Keep raw text if it's not JSON.
            }

            throw new Error(`Request failed (${response.status}): ${details || response.statusText}`)
        }

        if (!response.body) {
            throw new Error('Response body is empty.')
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()

        let buffer = ''
        let doneEmitted = false

        const emitDone = () => {
            if (doneEmitted) return
            doneEmitted = true
            onDone?.()
        }

        while (true) {
            const { done, value } = await reader.read()
            if (done) {
                emitDone()
                break
            }

            buffer += decoder.decode(value, { stream: true })
            const frames = buffer.split('\n\n')
            buffer = frames.pop() ?? ''

            for (const frame of frames) {
                const parsed = parseSseFrame(frame)
                if (!parsed) continue

                const { event, data } = parsed
                if (event === 'done') {
                    emitDone()
                    continue
                }

                let parsedData: unknown = data
                try {
                    parsedData = JSON.parse(data)
                } catch {
                    // keep raw string
                }

                onEvent?.(event, parsedData)

                if (
                    event === 'message' &&
                    parsedData &&
                    typeof parsedData === 'object' &&
                    'delta' in parsedData &&
                    typeof (parsedData as { delta: unknown }).delta === 'string'
                ) {
                    onTextDelta?.((parsedData as { delta: string }).delta)
                }

                if (
                    event === 'tool-call' &&
                    parsedData &&
                    typeof parsedData === 'object' &&
                    (parsedData as { type?: unknown }).type === 'tool-call-delta'
                ) {
                    onToolCall?.(parsedData as ToolCallMessage)
                }

                if (
                    event === 'tool-result' &&
                    parsedData &&
                    typeof parsedData === 'object' &&
                    (parsedData as { type?: unknown }).type === 'tool-result'
                ) {
                    onToolResult?.(parsedData as ToolResultMessage)
                }

                if (event === 'error') {
                    const message =
                        parsedData &&
                        typeof parsedData === 'object' &&
                        'message' in parsedData &&
                        typeof (parsedData as { message: unknown }).message === 'string'
                            ? (parsedData as { message: string }).message
                            : 'Stream error'
                    throw new Error(message)
                }
            }
        }
    } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown streaming error')
        if (error.name === 'AbortError') {
            return
        }
        onError?.(error)
    }
}

function parseSseFrame(frame: string): { event: string; data: string } | null {
    const lines = frame
        .split('\n')
        .map((line) => line.trimEnd())
        .filter(Boolean)

    if (lines.length === 0) return null

    let event = 'message'
    const dataParts: string[] = []

    for (const line of lines) {
        if (line.startsWith('event:')) {
            event = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
            dataParts.push(line.slice(5).trim())
        }
    }

    return {
        event,
        data: dataParts.join('\n'),
    }
}

export async function updateSettings(settings: Settings) {
    const response = await fetch('/settings', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(settings),
    }).then(async (res) => {
        if (!res.ok) {
            throw new Error(`Failed to update settings: ${res.status} ${res.statusText}`)
        }
        return (await res.json()) as Settings
    })

    return response
}

export async function getSettings() {
    const response = await fetch('/settings', {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
        },
    }).then(async (res) => {
        if (!res.ok) {
            throw new Error(`Failed to get settings: ${res.status} ${res.statusText}`)
        }
        return (await res.json()) as Settings
    })

    return response
}

export async function refreshCodexToken() {
    const response = await fetch('/settings/codex/refresh-token', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
    }).then(async (res) => {
        const payload = (await res.json()) as { message?: string } & Partial<Settings>

        if (!res.ok) {
            throw new Error(payload.message ?? `Failed to refresh Codex token: ${res.status} ${res.statusText}`)
        }

        return payload as Settings
    })

    return response
}
