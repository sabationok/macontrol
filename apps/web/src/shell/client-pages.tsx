'use client';

import { isPreviewStage } from '@/mocks/preview-stage';
import { AppearanceSection } from './appearance';
import { GlassBlurSectionIfStage } from './glass-blur';
import { PreviewSection } from './preview-section';
import { TimerSection } from './timer-section';

/**
 * Клієнтські вкладки сторінки «Налаштування» (owner, 2026-12-07; правило «one subject per page», `docs/sdui.md` §4):
 * «Загальні» — вузли сервера, «Вигляд» — те, що належить цьому клієнту, «Прев'ю» — інструмент stage preview.
 * Сервер про вигляд і прев'ю не знає, тому назви цих вкладок дає клієнт (погоджений виняток).
 */
export const SETTINGS_PAGE_ID = 'settings';

export type SettingsTabId = 'general' | 'appearance' | 'preview';

export interface SettingsTab {
  id: SettingsTabId;
  title: string;
  /** Хеш вкладки: перша — сама сторінка, решта — `settings/<id>`. */
  hash: string;
}

const ALL_TABS: SettingsTab[] = [
  { id: 'general', title: 'Загальні', hash: SETTINGS_PAGE_ID },
  { id: 'appearance', title: 'Вигляд', hash: `${SETTINGS_PAGE_ID}/appearance` },
  { id: 'preview', title: "Прев'ю", hash: `${SETTINGS_PAGE_ID}/preview` },
];

export function settingsTabs(): SettingsTab[] {
  return isPreviewStage() ? ALL_TABS : ALL_TABS.filter((tab) => tab.id !== 'preview');
}

/** `settings/appearance` → сторінка `settings` і її вкладка; інший хеш — як є, без вкладки. */
export function parseSettingsHash(hash: string): { pageHash: string; tab: SettingsTabId } {
  const prefix = `${SETTINGS_PAGE_ID}/`;
  if (!hash.startsWith(prefix)) return { pageHash: hash, tab: 'general' };
  const found = settingsTabs().find((tab) => tab.hash === hash);
  return { pageHash: SETTINGS_PAGE_ID, tab: found?.id ?? 'general' };
}

/** Вміст клієнтської вкладки; «Загальні» малює вузли сервера сам каркас. */
export function SettingsTabContent({ tab }: { tab: Exclude<SettingsTabId, 'general'> }) {
  if (tab === 'preview') return <PreviewSection />;
  return (
    <>
      <AppearanceSection />
      <GlassBlurSectionIfStage />
      <TimerSection />
    </>
  );
}
