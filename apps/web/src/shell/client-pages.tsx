'use client';

import { AppearanceSection } from './appearance';
import { GlassBlurSectionIfStage } from './glass-blur';
import { TimerSection } from './timer-section';
import { WEB_UI_PAIR_PAGE } from '@macontrol/contracts';
import { DevicePairContent } from '@/live/pairing/device-pair-content';

/**
 * Сторінки, назву і місце яких дає сервер (вкладки «Налаштувань»), а вміст малює сам клієнт: «Вигляд» належить
 * клієнту (тема, таймер — погоджений виняток); «Сполучити новий» — посилання своє для точки входу браузера. Вузлів у них немає.
 */
const SETTINGS_APPEARANCE_PAGE_ID = 'settings.appearance';

/** Сторінка з клієнтським вмістом: їй не треба чекати розмітки сервера (без скелетона). */
export function isClientPage(pageId: string | undefined): boolean {
  return pageId === SETTINGS_APPEARANCE_PAGE_ID || pageId === WEB_UI_PAIR_PAGE;
}

/** Клієнтський вміст сторінки `pageId`; null — сторінка вся з вузлів сервера. */
export function ClientPageContent({ pageId }: { pageId: string | undefined }) {
  if (pageId === WEB_UI_PAIR_PAGE) return <DevicePairContent />;
  if (pageId !== SETTINGS_APPEARANCE_PAGE_ID) return null;
  return (
    <>
      <AppearanceSection />
      <GlassBlurSectionIfStage />
      <TimerSection />
    </>
  );
}
