import { HttpException } from './http-exception.ts';

/** Тіло більше за це — відмова до розбору: виконавець не приймає великих записів. */
const MAX_BODY_BYTES = 1024 * 1024;

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new HttpException(413, 'BAD_REQUEST', 'Завеликий запит');
  try {
    const body = JSON.parse(text || '{}') as unknown;
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // нижче
  }
  throw new HttpException(400, 'BAD_REQUEST', 'Тіло — JSON-об’єкт');
}
