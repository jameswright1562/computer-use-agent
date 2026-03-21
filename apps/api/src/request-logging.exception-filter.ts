import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class RequestLoggingExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(RequestLoggingExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const errorPayload = isHttpException ? exception.getResponse() : undefined;
    const error =
      exception instanceof Error
        ? {
            name: exception.name,
            message: exception.message,
            stack: exception.stack,
          }
        : { value: exception };

    this.logger.error(
      JSON.stringify({
        event: 'request_failed',
        requestId: response.locals.requestId as string | undefined,
        method: request.method,
        path: request.originalUrl ?? request.url,
        status,
        query: request.query,
        params: request.params,
        error,
        errorPayload,
      }),
    );

    if (response.headersSent) {
      return;
    }

    const message = isHttpException
      ? extractHttpMessage(errorPayload)
      : 'Internal server error';

    response.status(status).json({
      statusCode: status,
      message,
      requestId: response.locals.requestId as string | undefined,
    });
  }
}

function extractHttpMessage(errorPayload: unknown): string {
  if (typeof errorPayload === 'string') {
    return errorPayload;
  }

  if (
    errorPayload &&
    typeof errorPayload === 'object' &&
    'message' in errorPayload
  ) {
    const payloadMessage = (errorPayload as { message?: unknown }).message;
    if (typeof payloadMessage === 'string') {
      return payloadMessage;
    }

    if (Array.isArray(payloadMessage)) {
      return payloadMessage.join(', ');
    }
  }

  return 'Request failed';
}
