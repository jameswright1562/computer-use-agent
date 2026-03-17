import { KeyboardTypeParams, KeyboardShortcutParams, ToolOutput } from '@computer-use-agent/shared'
import { BaseTool } from './base'

const robot = import('@jitsi/robotjs')

export class KeyboardTypeTool extends BaseTool<KeyboardTypeParams, ToolOutput> {
    constructor() {
        super('keyboard_type')
    }

    async exec(input: KeyboardTypeParams): Promise<ToolOutput> {
        (await robot).typeString(input.text)

        return (await this.maybeAutoScreenshot()) ?? await this.getMouseContext(input)
    }
}

export class KeyboardShortcutTool extends BaseTool<KeyboardShortcutParams, ToolOutput> {
    constructor() {
        super('keyboard_shortcut')
    }

    async exec(input: KeyboardShortcutParams): Promise<ToolOutput> {
        const robotInstance = await robot

        // Press keys in sequence
        if (input.keys.length === 1) {
            robotInstance.keyTap(input.keys[0].toLowerCase())
        } else {
            const modifiers = input.keys.slice(0, -1).map(k => k.toLowerCase())
            const key = input.keys[input.keys.length - 1].toLowerCase()
            robotInstance.keyTap(key, modifiers)
        }

        return (await this.maybeAutoScreenshot()) ?? await this.getMouseContext(input)
    }
}
