// One line for every API request: method, path, status and duration.
// Bodies, query strings and headers are never logged.
import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { logLine } from '../orchestrator/step-logger.js';

type Request = IncomingMessage & { originalUrl?: string };

@Injectable()
export class RequestLogger implements NestMiddleware {
  use(request: Request, response: ServerResponse, next: () => void): void {
    const started = Date.now();
    const path = (request.originalUrl ?? request.url ?? '').split('?')[0];
    // "close" also fires when a browser leaves a live event stream.
    response.on('close', () => {
      logLine(`${request.method} ${path} → ${response.statusCode} in ${Date.now() - started} ms`);
    });
    next();
  }
}
