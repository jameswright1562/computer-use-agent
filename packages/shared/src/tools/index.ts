import { z } from 'zod'

export type AgentToolName =
    | 'capture_screen'
    | 'active_window'
    | 'current_mouse_position'
    | 'run_shell_command'
    | 'discover_apps'
    | 'launch_app'
    | 'mouse_click'
    | 'mouse_move'
    | 'mouse_drag'
    | 'mouse_scroll'
    | 'keyboard_type'
    | 'keyboard_shortcut'
    | 'wait'

export interface ToolImpl<TInput = Pick<ToolDefinition, 'parameters'>, TOutput = ToolOutput> {
    name: AgentToolName
    exec: (input: TInput) => Promise<TOutput>
}

export interface ToolOutput {
    dataUrl?: string
    content: string
    metadata?: Record<string, unknown>
}

export interface ToolDefinition<ToolName = AgentToolName, TParameters = unknown> {
    name: ToolName
    description: string
    parameters: z.ZodType<TParameters>
}

export const MouseMoveParams = z.object({
    x: z.number(),
    y: z.number(),
})

export type MouseMoveParams = z.infer<typeof MouseMoveParams>

const EmptyParams = z.object({})

const RunShellCommandParams = z.object({
    command: z.string().describe('The exact command to run.'),
    shell: z.enum(['powershell', 'cmd']).optional().describe('Optional shell. Defaults to powershell.'),
    workingDirectory: z.string().optional().describe('Optional working directory. Defaults to the app working directory.'),
    timeoutMs: z.number().optional().describe('Optional timeout in milliseconds. Defaults to 120000.'),
})

const DiscoverAppsParams = z.object({
    query: z.string().describe('The application name or phrase to search for, for example Steam or Counter-Strike.'),
})

const LaunchAppParams = z.object({
    query: z.string().describe('The application name or direct launch target.'),
})

const MouseClickParams = z.object({
    x: z.number(),
    y: z.number(),
    button: z.enum(['left', 'right', 'middle']).optional(),
    clicks: z.number().optional().describe('Use 2 for a double click.'),
})

const MouseDragParams = z.object({
    startX: z.number().optional(),
    startY: z.number().optional(),
    endX: z.number(),
    endY: z.number(),
})

const MouseScrollParams = z.object({
    notches: z.number(),
    x: z.number().optional(),
    y: z.number().optional(),
})

const KeyboardTypeParams = z.object({
    text: z.string(),
})

const KeyboardShortcutParams = z.object({
    keys: z.array(z.string()),
})

const WaitParams = z.object({
    ms: z.number().describe('Milliseconds to wait.'),
})

export const TOOL_DEFINITIONS: ToolDefinition[] = [
    {
        name: 'capture_screen',
        description:
            'Capture the current desktop screenshot. Use this after navigation steps and before coordinate-based actions when you need fresh visual confirmation.',
        parameters: EmptyParams,
    },
    {
        name: 'active_window',
        description: 'Read the current foreground window title.',
        parameters: EmptyParams,
    },
    {
        name: 'current_mouse_position',
        description: 'Read the current mouse cursor position in both absolute screen coordinates and screenshot-relative coordinates.',
        parameters: EmptyParams,
    },
    {
        name: 'run_shell_command',
        description:
            'Execute a Windows terminal command directly. Prefer this for npm, bun, pip, git, file-system, and developer setup tasks instead of clicking around the UI.',
        parameters: RunShellCommandParams,
    },
    {
        name: 'discover_apps',
        description: 'Search installed Windows applications and Start menu shortcuts to find the best launch target for a user request.',
        parameters: DiscoverAppsParams,
    },
    {
        name: 'launch_app',
        description: 'Launch an application by name, app id, shortcut, or path. Prefer this over using the Windows Start menu.',
        parameters: LaunchAppParams,
    },
    {
        name: 'mouse_click',
        description:
            'Move to a coordinate relative to the latest screenshot and click there. Coordinates are screenshot pixels, not absolute monitor coordinates.',
        parameters: MouseClickParams,
    },
    {
        name: 'mouse_move',
        description: 'Move the mouse to a coordinate relative to the latest screenshot without clicking.',
        parameters: MouseMoveParams,
    },
    {
        name: 'mouse_drag',
        description: 'Drag from an optional start coordinate to an end coordinate, all relative to the latest screenshot.',
        parameters: MouseDragParams,
    },
    {
        name: 'mouse_scroll',
        description: 'Scroll the mouse wheel near an optional coordinate. Positive notches scroll up, negative notches scroll down.',
        parameters: MouseScrollParams,
    },
    {
        name: 'keyboard_type',
        description: 'Type arbitrary text into the focused application.',
        parameters: KeyboardTypeParams,
    },
    {
        name: 'keyboard_shortcut',
        description:
            'Send a keyboard shortcut or special key press. Keys must use uppercase names like CTRL, ALT, TAB, ENTER, ESC, WIN, A, B, F4, LEFT, or RIGHT.',
        parameters: KeyboardShortcutParams,
    },
    {
        name: 'wait',
        description: 'Pause briefly to let the UI update.',
        parameters: WaitParams,
    },
]

export const AUTO_SCREENSHOT_TOOLS = new Set<AgentToolName>([
    'launch_app',
    'mouse_click',
    'mouse_move',
    'mouse_drag',
    'mouse_scroll',
    'keyboard_type',
    'keyboard_shortcut',
    'wait',
])

export function formatToolNames(toolNames: AgentToolName[]): string {
    if (toolNames.length === 0) {
        return 'none'
    } else if (toolNames.length === 1) {
        return toolNames[0]
    } else {
        const allButLast = toolNames.slice(0, -1).join(', ')
        const last = toolNames[toolNames.length - 1]
        return `${allButLast}, and ${last}`
    }
}
