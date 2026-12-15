import type { UiShell } from '@macontrol/contracts';

export type Stage = 'dev' | 'production' | 'preview';

/**
 * Що віддав `/api/ui/shell`: індекс роутів з Upstash або `shell: null` з причиною (`reason`). Сторінки — окремо,
 * `/api/ui/pages/<id>`, по одній.
 */
export interface ShellResponse {
  shell: UiShell | null;
  stage: Stage;
  reason: string | null;
}
