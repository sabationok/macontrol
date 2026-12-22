import type { ModuleManifest } from '../../types/module-manifest';

/** Кидає помилку маніфесту модуля з причиною. */
export type ManifestFail = (reason: string) => never;

/** Одна перевірка частини маніфесту: викликає `fail`, коли декларація хибна. */
export type ManifestCheck = (module: ModuleManifest, fail: ManifestFail) => void;
