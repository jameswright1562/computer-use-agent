import { AgentToolName, AUTO_SCREENSHOT_TOOLS, ToolImpl, ToolOutput } from '@computer-use-agent/shared'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const robot = import('@jitsi/robotjs')
const screenshotDesktop = import('screenshot-desktop')

export abstract class BaseTool<TInput, TOutput extends ToolOutput> implements ToolImpl<TInput> {
    name: AgentToolName

    constructor(name: AgentToolName) {
        this.name = name
    }

    abstract exec(input: TInput): Promise<ToolOutput>

    protected async maybeAutoScreenshot(originalOutput?: TOutput): Promise<ToolOutput | null> {
        if (this.shouldAutoScreenshot()) {
            const pathToScreenshot = await this.takeScreenshot()
            const screen = (await robot).getScreenSize()
            const mousePos = (await robot).getMousePos()
            return {
                dataUrl: `data:image/png;base64,${pathToScreenshot.toString('base64')}`,
                content: `${originalOutput?.content || ''}. Auto-took screenshot after executing ${this.name}. Current mouse position is (${mousePos.x}, ${mousePos.y}) and screen size is (${screen.width}x${screen.height}).`,
                metadata: {
                    ...originalOutput?.metadata,
                    capturedAt: new Date().toISOString(),
                },
            }
        }
        return null
    }

    private shouldAutoScreenshot(): boolean {
        return AUTO_SCREENSHOT_TOOLS.has(this.name)
    }

    protected async getMouseContext(input: unknown): Promise<ToolOutput> {
        const screenSize = (await robot).getScreenSize()
        const mousePos = (await robot).getMousePos()

        return {
            content: `Executed ${this.name} with input ${JSON.stringify(
                input,
            )}. Current mouse position is (${mousePos.x}, ${mousePos.y}) and screen size is (${screenSize.width}x${screenSize.height}).`,
            metadata: {
                input,
                mousePosition: mousePos,
                screenSize,
            },
        }
    }

    protected async takeScreenshot(): Promise<Buffer> {
        const imagesDir = join(tmpdir(), 'agent-screenshots')
        const pathExists = await existsSync(imagesDir)
        if(!pathExists)
            mkdirSync(imagesDir)
        const path = join(imagesDir, `${randomUUID()}.png`)
        const png = await (await screenshotDesktop).default({ format: 'png' })
        await writeFile(path, png)
        return png
    }
}
