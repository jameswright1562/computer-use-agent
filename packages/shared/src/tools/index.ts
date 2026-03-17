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

export interface ToolImpl<TParams = unknown> {
    name: AgentToolName
    exec: (input: TParams) => Promise<ToolOutput>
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

export type ToolDefinitons = {
    [K in AgentToolName]: ToolDefinition<K>
}

/** Map of tool name → factory that returns a ToolImpl with the correct params type for that tool */
export type ToolExecutorMap = {
    [K in AgentToolName]: () => ToolImpl<z.infer<ToolDefinitons[K]['parameters']>>
}

export type MouseMoveParams = z.infer<typeof MouseMoveParams>
export type RunShellCommandParams = z.infer<typeof RunShellCommandParams>
export type DiscoverAppsParams = z.infer<typeof DiscoverAppsParams>
export type LaunchAppParams = z.infer<typeof LaunchAppParams>
export type MouseClickParams = z.infer<typeof MouseClickParams>
export type MouseDragParams = z.infer<typeof MouseDragParams>
export type MouseScrollParams = z.infer<typeof MouseScrollParams>
export type KeyboardTypeParams = z.infer<typeof KeyboardTypeParams>
export type KeyboardShortcutParams = z.infer<typeof KeyboardShortcutParams>
export type WaitParams = z.infer<typeof WaitParams>

const EmptyParams = z.object({})

export const MouseMoveParams = z.object({
    x: z.number(),
    y: z.number(),
})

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

export const TOOL_DEFINITIONS: ToolDefinitons = {
    capture_screen: {
        name: 'capture_screen',
        description:
            'Capture the current desktop screenshot. Use this after navigation steps and before coordinate-based actions when you need fresh visual confirmation.',
        parameters: EmptyParams,
    },
    active_window: {
        name: 'active_window',
        description: 'Read the current foreground window title.',
        parameters: EmptyParams,
    },
    current_mouse_position: {
        name: 'current_mouse_position',
        description:
            'Read the current mouse cursor position in both absolute screen coordinates and screenshot-relative coordinates.',
        parameters: EmptyParams,
    },
    run_shell_command: {
        name: 'run_shell_command',
        description:
            'Execute a Windows terminal command directly. Prefer this for npm, bun, pip, git, file-system, and developer setup tasks instead of clicking around the UI.',
        parameters: RunShellCommandParams,
    },
    discover_apps: {
        name: 'discover_apps',
        description:
            'Search installed Windows applications and Start menu shortcuts to find the best launch target for a user request.',
        parameters: DiscoverAppsParams,
    },
    launch_app: {
        name: 'launch_app',
        description:
            'Launch an application by name, app id, shortcut, or path. Prefer this over using the Windows Start menu.',
        parameters: LaunchAppParams,
    },
    mouse_click: {
        name: 'mouse_click',
        description:
            'Move to a coordinate relative to the latest screenshot and click there. Coordinates are screenshot pixels, not absolute monitor coordinates.',
        parameters: MouseClickParams,
    },
    mouse_move: {
        name: 'mouse_move',
        description: 'Move the mouse to a coordinate relative to the latest screenshot without clicking.',
        parameters: MouseMoveParams,
    },
    mouse_drag: {
        name: 'mouse_drag',
        description:
            'Drag from an optional start coordinate to an end coordinate, all relative to the latest screenshot.',
        parameters: MouseDragParams,
    },
    mouse_scroll: {
        name: 'mouse_scroll',
        description:
            'Scroll the mouse wheel near an optional coordinate. Positive notches scroll up, negative notches scroll down.',
        parameters: MouseScrollParams,
    },
    keyboard_type: {
        name: 'keyboard_type',
        description: 'Type arbitrary text into the focused application.',
        parameters: KeyboardTypeParams,
    },
    keyboard_shortcut: {
        name: 'keyboard_shortcut',
        description:
            'Send a keyboard shortcut or special key press. Keys must use uppercase names like CTRL, ALT, TAB, ENTER, ESC, WIN, A, B, F4, LEFT, or RIGHT.',
        parameters: KeyboardShortcutParams,
    },
    wait: {
        name: 'wait',
        description: 'Pause briefly to let the UI update.',
        parameters: WaitParams,
    },
}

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
