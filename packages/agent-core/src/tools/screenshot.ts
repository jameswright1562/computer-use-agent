import { ToolOutput } from '@computer-use-agent/shared'
import { BaseTool } from './base'

export class CaptureScreenTool extends BaseTool<Record<string, never>, ToolOutput> {
    constructor() {
        super('capture_screen')
    }

    async exec(): Promise<ToolOutput> {
        const screenshot = await this.takeScreenshot()
        return {
            dataUrl: `data:image/png;base64,${screenshot.toString('base64')}`,
            content: 'Screenshot captured successfully',
            metadata: {
                capturedAt: new Date().toISOString(),
            },
        }
    }
}
