import { MouseClickParams, ToolOutput } from '@computer-use-agent/shared'
import { BaseTool } from './base'

const robot = import('@jitsi/robotjs')

export class MouseClickTool extends BaseTool<MouseClickParams, ToolOutput> {
    constructor() {
        super('mouse_click')
    }

    async exec(input: MouseClickParams): Promise<ToolOutput> {
        const robotInstance = await robot

        // Move to position first
        robotInstance.moveMouse(input.x, input.y)

        // Click with specified button
        const button = input.button || 'left'
        const clicks = input.clicks || 1

        for (let i = 0; i < clicks; i++) {
            robotInstance.mouseClick(button)
            if (i < clicks - 1) {
                await new Promise(resolve => setTimeout(resolve, 50))
            }
        }

        return (await this.maybeAutoScreenshot()) ?? await this.getMouseContext(input)
    }
}
