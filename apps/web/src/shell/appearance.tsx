'use client';

import { AppearanceSection as UmbraAppearanceSection } from '@sabationok/umbra-ui';
import { APPEARANCE } from './theme-boot';

/**
 * Секція «Вигляд» першою на вкладці «Налаштування › Вигляд»: тема, акцент і фон цього браузера (власник 2026-11-27: окремо в
 * кожному клієнті, сервер про них не знає). Розмітка й логіка в лібі Umbra; тут лише налаштування MaControl.
 */
export function AppearanceSection() {
  return <UmbraAppearanceSection config={APPEARANCE} />;
}
