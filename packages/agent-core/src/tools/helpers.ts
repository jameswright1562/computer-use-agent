import { TOOL_DEFINITIONS, ToolImpl, AgentToolName, ToolOutput } from '@computer-use-agent/shared'
import {
    MouseMoveTool,
    MouseClickTool,
    CaptureScreenTool,
    KeyboardTypeTool,
    KeyboardShortcutTool,
    WaitTool,
    RunShellCommandTool,
} from './index'

const executors: Partial<Record<AgentToolName, () => ToolImpl<any>>> = {
    mouse_move: () => new MouseMoveTool(),
    mouse_click: () => new MouseClickTool(),
    capture_screen: () => new CaptureScreenTool(),
    keyboard_type: () => new KeyboardTypeTool(),
    keyboard_shortcut: () => new KeyboardShortcutTool(),
    wait: () => new WaitTool(),
    run_shell_command: () => new RunShellCommandTool(),
    // TODO: Implement remaining tools:
    // active_window, current_mouse_position,
    // discover_apps, launch_app, mouse_drag, mouse_scroll
}
// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace Helpers {

    export async function executeTool(toolInput: { name: AgentToolName; parameters: any; description?: string }): Promise<ToolOutput> {
        console.log('Executing tool:', toolInput)
        const { parameters: schemaObj } = TOOL_DEFINITIONS[toolInput.name]
        const { success, data } = schemaObj.safeParse(toolInput.parameters)
        if (!success) throw new Error(`Invalid parameters for tool ${toolInput.name}`)
        const toolExec = executors[toolInput.name]
        if (!toolExec) throw new Error(`Tool ${toolInput.name} not supported`)
        return await toolExec().exec(data)
    }
}