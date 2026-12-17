import type { UiNode } from '@macontrol/contracts';

/** Вузли-списки (`items`, `list`, `masterDetail`) — власний блок (ListLayout), без панелі секції. */
const LIST_NODE_TYPES: ReadonlySet<string> = new Set(['items', 'list', 'masterDetail']);

/**
 * Перемикач вигляду секції (`tabs`) теж власний блок, як список: він сам малює доріжку сегментів на фоні сторінки
 * (без картки навколо) і картку з активним пунктом під нею. Діти до нього лишаються в картці вище (після назви
 * секції), діти після нього — у картці нижче. Правило одне для всіх сторінок, сервер місця не вказує.
 */
const OWN_BLOCK_TYPES: ReadonlySet<string> = new Set([...LIST_NODE_TYPES, 'tabs']);

export function isOwnBlock(node: UiNode): boolean {
  return OWN_BLOCK_TYPES.has(node.type);
}

/** Ділить дітей секції на блоки: власний блок — сам, суміжні решта — разом (одна картка). */
export function splitSectionBlocks(nodes: UiNode[]): UiNode[][] {
  const blocks: UiNode[][] = [];
  for (const child of nodes) {
    const last = blocks[blocks.length - 1];
    if (last && !isOwnBlock(child) && !isOwnBlock(last[0]!)) last.push(child);
    else blocks.push([child]);
  }
  return blocks;
}
