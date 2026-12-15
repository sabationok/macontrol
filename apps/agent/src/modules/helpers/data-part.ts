import type { UiDataQuery } from '@macontrol/contracts';

/** Частини джерела: назва частини (`query.part`) → ледача функція, що рахує пропи одного вузла. */
export type DataParts = Record<string, () => unknown>;

/** Частина за запитом; невідома частина чи її відсутність у запиті — `null` (вузол не малюється). */
export function dataPart(parts: DataParts, query: UiDataQuery): unknown {
  const read = typeof query.part === 'string' ? parts[query.part] : undefined;
  return read ? read() : null;
}
