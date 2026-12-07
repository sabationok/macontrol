'use client';

import { SETTINGS_PREVIEW_PAGE_ID } from '@/mocks/preview-settings-page';
import { AppearanceSection } from './appearance';
import { GlassBlurSectionIfStage } from './glass-blur';
import { PreviewSection } from './preview-section';
import { TimerSection } from './timer-section';

/**
 * Сторінки, назву і місце яких дає сервер (вкладки «Налаштувань»), а вміст малює сам клієнт: «Вигляд» належить
 * клієнту (тема, таймер — погоджений виняток), «Прев'ю» — інструмент stage preview. Вузлів у них немає.
 */
const SETTINGS_APPEARANCE_PAGE_ID = 'settings-appearance';

/** Клієнтський вміст сторінки `pageId`; null — сторінка вся з вузлів сервера. */
export function ClientPageContent({ pageId }: { pageId: string | undefined }) {
  if (pageId === SETTINGS_PREVIEW_PAGE_ID) return <PreviewSection />;
  if (pageId !== SETTINGS_APPEARANCE_PAGE_ID) return null;
  return (
    <>
      <AppearanceSection />
      <GlassBlurSectionIfStage />
      <TimerSection />
    </>
  );
}
