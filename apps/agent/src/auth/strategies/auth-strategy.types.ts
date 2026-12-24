import type { Request, Response } from 'express';
import type { AppNextStep } from '@macontrol/contracts';
import type { AuthStrategyId, Principal } from '../types/principal.types';

/**
 * Стратегія одного каналу. `matches` впізнає канал за ознакою, яку клієнт не підробить (локальний порт сокета,
 * адреса, транспорт), а не за хедером. `authenticate` перевіряє канал (кидає 403, якщо канал закритий) і повертає,
 * хто прийшов; null — анонім (його пустять лише `@PublicRoute`).
 */
export interface AuthStrategy {
  readonly id: AuthStrategyId;
  matches(req: Request): boolean;
  /** Браузер входить сесією цим шляхом: без principal клієнт отримує `next` (вхід або сполучення), а не просто 401. */
  signsIn(req: Request): boolean;
  /** `res` — щоб канал, який сам відкриває сесію (tailnet), поставив кукі на цю ж відповідь. */
  authenticate(req: Request, res: Response): Principal | null;
  /** Куди слати браузер без сесії. Нема — сполучений пристрій іде на вхід паролем, несполучений на сполучення. */
  entryStep?(req: Request, principal: Principal | null): AppNextStep;
}

/** Bearer з `Authorization`; '' — немає. */
export function readBearer(req: Request): string {
  const header = req.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}
