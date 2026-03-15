import {
  Body,
  Controller,
  Post,
  Res,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { AgentService } from './agent.service';
import type { Response } from 'express';
import { AgentConfig } from '@computer-use-agent/shared';
import { SettingsService } from './settings.service';

@Controller('agent')
export class AgentController {
  constructor(
    private readonly agentService: AgentService,
    private readonly settingsService: SettingsService,
  ) {}

  @Post('/chat')
  async chat(
    @Body() body: { message: string; modelId?: string; chatId?: string },
    @Res() res: Response,
  ) {
    const agent = this.agentService.getAgent();

    if (!agent) {
      throw new HttpException('No agent configured', HttpStatus.BAD_REQUEST);
    }

    const output = await agent.sendMessage(
      body.message,
      body.modelId,
      body.chatId,
    );

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    output.on('error', (err) => {
      const payload = JSON.stringify({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unknown stream error',
      });

      res.write(`event: error\n`);
      res.write(`data: ${payload}\n\n`);
      res.end();
    });

    output.on('end', () => {
      res.write(`event: done\n`);
      res.write(`data: [DONE]\n\n`);
      res.end();
    });

    output.pipe(res, { end: false });
  }

  @Post('/set-agent')
  setAgent(@Body() body: { config: AgentConfig }) {
    this.agentService.setAgent(body.config);
    return this.settingsService.getSettings();
  }
}
