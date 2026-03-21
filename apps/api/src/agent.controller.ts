import {
  Body,
  Controller,
  Post,
  Res,
  HttpException,
  HttpStatus,
  Logger,
  Req,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { AgentService } from './agent.service';
import type { Request, Response } from 'express';
import { AgentConfig } from '@computer-use-agent/shared';
import { SettingsService } from './settings.service';

@Controller('agent')
export class AgentController {
  private readonly logger = new Logger(AgentController.name);

  constructor(
    private readonly agentService: AgentService,
    private readonly settingsService: SettingsService,
  ) {}

  @Post('/chat')
  async chat(
    @Body() body: { message: string; modelId?: string; chatId?: string },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const agent = this.agentService.getAgent();

    if (!agent) {
      throw new HttpException('No agent configured', HttpStatus.BAD_REQUEST);
    }

    const chatId = body.chatId ?? `chat-${Date.now()}`;
    const chatHistory = this.settingsService.getSelectedAgentChatHistory(chatId);

    let output;

    try {
      output = await agent.sendMessage(body.message, body.modelId, chatId, chatHistory);
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'agent_send_message_failed',
          requestId: res.locals.requestId as string | undefined,
          path: req.originalUrl ?? req.url,
          modelId: body.modelId,
          chatId,
          messageLength: body.message?.length ?? 0,
          error:
            error instanceof Error
              ? {
                  name: error.name,
                  message: error.message,
                  stack: error.stack,
                }
              : { value: error },
        }),
      );

      throw mapAgentErrorToHttpException(error);
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let sseBuffer = '';
    let assistantText = '';

    output.on('data', (chunk: Buffer | string) => {
      const piece = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      sseBuffer += piece;

      const frames = sseBuffer.split('\n\n');
      sseBuffer = frames.pop() ?? '';

      for (const frame of frames) {
        const parsed = parseSseFrame(frame);
        if (!parsed || parsed.event !== 'message') {
          continue;
        }

        try {
          const payload = JSON.parse(parsed.data) as {
            type?: string;
            delta?: string;
          };

          if (payload.type === 'text-delta' && typeof payload.delta === 'string') {
            assistantText += payload.delta;
          }
        } catch {
          // ignore malformed SSE payloads
        }
      }
    });

    output.on('error', (err: Error) => {
      this.logger.error(
        JSON.stringify({
          event: 'agent_stream_failed',
          requestId: res.locals.requestId as string | undefined,
          path: req.originalUrl ?? req.url,
          modelId: body.modelId,
          chatId,
          messageLength: body.message?.length ?? 0,
          error: {
            name: err.name,
            message: err.message,
            stack: err.stack,
          },
        }),
      );

      const payload = JSON.stringify({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unknown stream error',
      });

      res.write(`event: error\n`);
      res.write(`data: ${payload}\n\n`);
      res.end();
    });

    output.on('end', () => {
      if (assistantText.trim().length > 0) {
        void this.settingsService.appendSelectedAgentChatTurn({
          chatId,
          userMessage: body.message,
          assistantMessage: assistantText,
        });
      }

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

function parseSseFrame(frame: string): { event: string; data: string } | null {
  const lines = frame
    .split('\n')
    .map((line) => line.trimEnd())
    .filter(Boolean);

  if (lines.length === 0) return null;

  let event = 'message';
  const dataParts: string[] = [];

  for (const line of lines) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataParts.push(line.slice(5).trim());
    }
  }

  return {
    event,
    data: dataParts.join('\n'),
  };
}

function mapAgentErrorToHttpException(error: unknown): HttpException {
  const message =
    error instanceof Error ? redactSensitiveTokens(error.message) : 'Agent request failed';

  if (/auth file not found|missing an access token|refresh token/i.test(message)) {
    return new BadRequestException(
      `${message}. Check Codex credentials in Settings or ensure auth.json exists.`,
    );
  }

  if (/401|403|unauthoriz|forbidden/i.test(message)) {
    return new UnauthorizedException(message);
  }

  return new HttpException(message, HttpStatus.INTERNAL_SERVER_ERROR);
}

function redactSensitiveTokens(input: string): string {
  return input
    .replace(/\bsk-[A-Za-z0-9_-]{10,}\b/g, 'sk-***')
    .replace(/[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/g, '[redacted-jwt]')
    .replace(/(access[_-]?token"?\s*[:=]\s*"?)[^"\s]+/gi, '$1***')
    .replace(/(refresh[_-]?token"?\s*[:=]\s*"?)[^"\s]+/gi, '$1***');
}
