import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AppResponse } from '../common/app-response';
import { DataQueryDto } from './dto/data-query.dto';
import { DataWatchDto } from './dto/data-watch.dto';
import { DataRegistryService } from './data-registry.service';
import { DataWatchService } from './data-watch.service';
import { sendCached } from './helpers/send-cached';

/** Web UI агента (LAN, Tailscale) бачить scope local, як `ui.controller.ts`. */
const UI_SCOPE = 'local';

/**
 * Дані за запитом (`docs/state-shape-spec.md`, «Дані за запитом, не в стейті»): значення джерела вузла і підписки
 * клієнта живого каналу на джерела видимих вузлів (звідси `data.stale` лише підписникам).
 */
@Controller('api/ui')
export class DataController {
  constructor(
    private readonly _registry: DataRegistryService,
    private readonly _watch: DataWatchService,
  ) {}

  /** Значення джерела за query-рядком; ETag `"local:data:<source>:<rev>"`, той самий — `304`. */
  @Get('data/:source')
  async getData(@Param('source') source: string, @Query() rawQuery: unknown, @Req() req: Request, @Res() res: Response) {
    const reply = await this._registry.read(source, UI_SCOPE, DataQueryDto.parse(rawQuery));
    sendCached(req, res, `${UI_SCOPE}:data:${reply.source}:${reply.rev}`, AppResponse.ok(reply));
  }

  /** `data.watch` для Web UI: вузол з'явився на екрані. */
  @Post('live/watch')
  @HttpCode(HttpStatus.NO_CONTENT)
  watch(@Body() body: unknown): void {
    const dto = DataWatchDto.parse(body);
    this._watch.watch(dto.client, dto.sources);
  }

  /** `data.unwatch` для Web UI: вузол сховався або зник. */
  @Post('live/unwatch')
  @HttpCode(HttpStatus.NO_CONTENT)
  unwatch(@Body() body: unknown): void {
    const dto = DataWatchDto.parse(body);
    this._watch.unwatch(dto.client, dto.sources);
  }
}
