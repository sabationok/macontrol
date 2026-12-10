'use client';

import { DevIndicator } from '../vendor/dev-indicator';
import '../vendor/dev-indicator/dev-indicator.css';
import devBuild from '../generated/dev-build.json';
import type { DevBuild } from '../vendor/dev-indicator';

const passport = devBuild as DevBuild;

/**
 * Паспорт збірки пише `pnpm gen:dev-build` перед dev / build; у production індикатор нічого не малює.
 * Stage і NODE_ENV — рядками самої збірки (owner, 2026-12-08), не з паспорта: stage — `NEXT_PUBLIC_STAGE`, з яким
 * зібрано клієнт, NODE_ENV — що вбудував Next.
 */
const build: DevBuild = {
  ...passport,
  extra: [
    { label: 'Stage', value: process.env.NEXT_PUBLIC_STAGE || passport.stage },
    { label: 'NODE_ENV', value: process.env.NODE_ENV },
    ...(passport.extra ?? []),
  ],
};

export function DevBuildIndicator() {
  return <DevIndicator build={build} defaultMode="floating" defaultStripEdge="bottom" />;
}
