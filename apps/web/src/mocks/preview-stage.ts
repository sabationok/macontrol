/**
 * Stage preview (owner, 2026-12-05): окремий деплой без сервера MaControl. Там і лише там Web UI іде через інтерцептор
 * прев'ю на мок-модулях; на dev і production режиму прев'ю немає. Stage збірки — `STAGE` на час білду
 * (`scripts/deploy-web.sh <stage>`), у клієнті — `NEXT_PUBLIC_STAGE`.
 */
export const PREVIEW_STAGE = 'preview';

export function isPreviewStage(): boolean {
  return process.env.NEXT_PUBLIC_STAGE === PREVIEW_STAGE;
}
