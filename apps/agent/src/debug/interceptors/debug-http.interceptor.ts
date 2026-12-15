import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { DEBUG_CORRELATION_HEADER } from '@macontrol/contracts';
import { isAuthRoute, redactHeaders } from '../helpers/redact';
import { DebugRecorderService } from '../services/debug-recorder.service';

/** Живий потік пише свій контролер (кожне повідомлення окремо), не цей перехоплювач. */
const STREAM_ROUTES = new Set(['/api/ui/live']);
const CORRELATION_ID = /^[\w.:-]{1,80}$/;

/**
 * Рекордер HTTP: один на весь сервер (APP_INTERCEPTOR). Повертає id кореляції в заголовку завжди; пише запит і
 * відповідь лише поки діє сесія Debug для Web UI. Тіла маршрутів входу й сполучення не пише.
 */
@Injectable()
export class DebugHttpInterceptor implements NestInterceptor {
  constructor(private readonly _recorder: DebugRecorderService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const header = req.headers[DEBUG_CORRELATION_HEADER];
    const correlationId = typeof header === 'string' && CORRELATION_ID.test(header) ? header : randomUUID();
    if (!res.headersSent) res.setHeader(DEBUG_CORRELATION_HEADER, correlationId);
    const path = req.path;
    if (STREAM_ROUTES.has(path) || !this._recorder.isOn('web')) return next.handle();
    const route = path.replace(/^(\/api\/devices\/pair\/)[^/]+$/, '$1:requestId');
    const name = `${req.method} ${route}`;
    const omitPayload = isAuthRoute(path);
    const started = Date.now();
    this._recorder.record({
      client: 'web',
      channel: 'http',
      direction: 'in',
      kind: 'request',
      name,
      correlationId,
      omitPayload,
      payload: { headers: redactHeaders(req.headers), query: req.query, body: req.body },
    });
    const done = (status: number, payload: unknown, isError: boolean) =>
      this._recorder.record({
        client: 'web',
        channel: 'http',
        direction: 'out',
        kind: isError ? 'error' : 'response',
        name,
        correlationId,
        status,
        durationMs: Date.now() - started,
        omitPayload,
        payload,
      });
    return next.handle().pipe(
      tap({
        next: (body) => done(res.statusCode, body, false),
        error: (error: { status?: number; message?: string }) => done(error?.status ?? 500, { message: error?.message }, true),
      }),
    );
  }
}
