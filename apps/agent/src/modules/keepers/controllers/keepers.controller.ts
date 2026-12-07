import { Body, Controller, Delete, Get, Headers, HttpStatus, Param, Post } from '@nestjs/common';
import { API_ERROR_CODES, AppException } from '../../../common/app-exception';
import { AppResponse } from '../../../common/app-response';
import { ModulesService } from '../../modules.service';
import { KEEPERS_MODULE } from '../constants/keepers';
import type { CreateKeeperRequestDto } from '../dto/create-keeper-request.dto';
import type { KeeperRequestBodyDto } from '../dto/keeper-request-body.dto';
import type { KeeperRequestViewDto } from '../dto/keeper-request-view.dto';
import { keeperRequestView } from '../helpers/keeper-request-view';
import { keeperTokenMatches } from '../helpers/keeper-token-matches';
import { keepersPolicy } from '../helpers/keepers-policy';
import { KeeperRequestsService } from '../services/keeper-requests.service';

const MAX_TEXT = 200;
const MAX_HOLD_MINUTES = 24 * 60;
const TOKEN_HEADER = 'x-keeper-token';

function invalid(message: string): AppException {
  return new AppException(API_ERROR_CODES.invalidCommand, message, HttpStatus.BAD_REQUEST);
}

function text(raw: unknown, field: string, required: boolean): string | null {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) {
    if (required) throw invalid(`${field} is required`);
    return null;
  }
  if (value.length > MAX_TEXT) throw invalid(`${field} is longer than ${MAX_TEXT}`);
  return value;
}

function minutes(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > MAX_HOLD_MINUTES) throw invalid(`holdMinutes must be an integer 1–${MAX_HOLD_MINUTES}`);
  return value;
}

function id(raw: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) throw invalid('Bad request id');
  return value;
}

/**
 * Запити програм тримати Mac без сну (Keepers). Кличе MCP-сервер MaControl чи хук програми з цього Mac. Рішення —
 * правило програми, «Нові програми» або власник на сторінці «Програми». Програма питає стан і відпускає Mac за id з
 * токеном запиту (`x-keeper-token`), який отримала при створенні: чужий запит за послідовним id не відкрити.
 */
@Controller('api/keepers/requests')
export class KeepersController {
  constructor(
    private readonly _modules: ModulesService,
    private readonly _requests: KeeperRequestsService,
  ) {}

  @Post()
  create(@Body() body: KeeperRequestBodyDto): AppResponse<KeeperRequestViewDto> {
    const app = text(body?.app, 'app', true) as string;
    const dto: CreateKeeperRequestDto = {
      app,
      title: text(body?.title, 'title', false) ?? app,
      reason: text(body?.reason, 'reason', false),
      via: 'app',
      holdMinutes: minutes(body?.holdMinutes),
    };
    const policy = keepersPolicy(this._modules.context(KEEPERS_MODULE));
    const { request, created } = this._requests.request(dto, policy);
    // Токен — лише тому, хто створив запит: назва програми не перевіряється, тож повтор чужим не віддає секрет.
    return AppResponse.ok(created ? { ...keeperRequestView(request), token: request.token } : keeperRequestView(request));
  }

  @Get(':id')
  get(@Param('id') raw: string, @Headers(TOKEN_HEADER) token?: string): AppResponse<KeeperRequestViewDto> {
    return AppResponse.ok(keeperRequestView(this._own(raw, token)));
  }

  /** Програма відпускає Mac або знімає запит, що ще чекає. */
  @Delete(':id')
  release(@Param('id') raw: string, @Headers(TOKEN_HEADER) token?: string): AppResponse<KeeperRequestViewDto> {
    const request = this._requests.release({ id: this._own(raw, token).id });
    return AppResponse.ok(keeperRequestView(request!));
  }

  /** Запит цієї програми: є і токен збігається. Інакше — та сама відповідь, що й «немає», без підказки про id. */
  private _own(raw: string, token: string | undefined) {
    const request = this._requests.find({ id: id(raw) });
    if (!request || !keeperTokenMatches(request.token, token)) throw invalid('No such request');
    return request;
  }
}
