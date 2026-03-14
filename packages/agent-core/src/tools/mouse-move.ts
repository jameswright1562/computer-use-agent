import { MouseMoveParams, ToolOutput } from "@computer-use-agent/shared";
import { BaseTool } from "./base";
const robot = await import("robotjs");
    

export class MouseMoveTool extends BaseTool<MouseMoveParams, ToolOutput> {
  constructor() {
    super("mouse_move");
  }

  async exec(input: MouseMoveParams): Promise<ToolOutput> {
    robot.moveMouse(input.x, input.y);

    return await this.maybeAutoScreenshot() ?? this.getMouseContext(input);
  }
}