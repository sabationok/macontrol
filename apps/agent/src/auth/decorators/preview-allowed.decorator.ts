import { SetMetadata } from '@nestjs/common';

export const PREVIEW_ALLOWED = 'previewAllowed';
/** Запис, дозволений і в режимі прев'ю Web UI (вхід, вихід, продовження сесії). Решта записів у прев'ю — 403. */
export const PreviewAllowed = () => SetMetadata(PREVIEW_ALLOWED, true);
