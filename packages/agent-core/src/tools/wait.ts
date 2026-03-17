import { WaitParams, ToolOutput } from '@computer-use-agent/shared'
import { BaseTool } from './base'

export class WaitTool extends BaseTool<WaitParams, ToolOutput> {
    constructor() {
        super('wait')
    }

    async exec(input: WaitParams): Promise<ToolOutput> {
        await new Promise(resolve => setTimeout(resolve, input.ms))

        return (await this.maybeAutoScreenshot()) ?? {
            content: `Waited for ${input.ms}ms`,
            metadata: { duration: input.ms },
        }
    }
}
