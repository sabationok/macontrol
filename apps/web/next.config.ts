import type { NextConfig } from 'next';
import { join } from 'node:path';
import { pickStoreProvider, STORE_DRIVER_FILE } from './store-provider.config';

/**
 * Дві збірки з одного коду, як у web.
 * - vercel (за замовчуванням): Next-сервер, індекс і сторінки читають route handlers з Upstash, клієнт лише показує його.
 *   Файли *.vercel.tsx і route handlers `route.ts`. Без суфікса, бо Next 15.5 не генерує client-reference-manifest
 *   для `route.vercel.ts`, а трейс на нього посилається, і деплой на Vercel падає з ENOENT.
 * - local: статичний експорт, який роздає агент на Mac; індекс, сторінки й події йдуть у його API на тому ж origin.
 *   Файли *.local.tsx; `.ts` у `app/` (route handlers) сюди не потрапляють.
 * Спільні файли — `.tsx` без суфікса (layout, `manifest.tsx`), вони потрапляють в обидві.
 */
const local = process.env.BUILD_TARGET === 'local';
// Драйвер сховища обирає збірка (docs/state-shape-spec.md, 4б.12): невідомий STORE_PROVIDER валить збірку.
const storeProvider = pickStoreProvider(process.env);

const config: NextConfig = {
  pageExtensions: local ? ['local.tsx', 'tsx'] : ['vercel.tsx', 'tsx', 'ts'],
  output: local ? 'export' : undefined,
  // Статику роздає express.static агента: `/app/login/` → `app/login/index.html`, без підбору `.html`.
  trailingSlash: local,
  // `NEXT_DIST_DIR`: збірки stage dev і preview на раннері живуть поруч і не затирають одна одну.
  distDir: local ? 'out' : (process.env.NEXT_DIST_DIR ?? '.next'),
  // Корінь монорепо: трейс бере залежності з кореневого node_modules, а Vercel рахує від нього шлях до apps/web.
  outputFileTracingRoot: join(__dirname, '..', '..'),
  transpilePackages: ['@macontrol/contracts', '@macontrol/channel'],
  env: { NEXT_PUBLIC_BUILD_TARGET: local ? 'local' : 'vercel', NEXT_PUBLIC_STAGE: process.env.STAGE ?? '' },
  // Сторінки застосунку живуть за адресою `/app/<id сторінки>` (docs/web-routes-spec.md): жодного файлу під такий шлях
  // немає, тож будь-який, що не збігся з `/app/login`, `/app/pair` тощо, віддає застосунок (на Vercel він на `/`, локально на `/app`). `fallback` іде після сторінок.
  // Статичний експорт rewrites не знає: там цей самий fallback робить агент (`apps/agent/src/main.ts`).
  ...(local ? {} : { rewrites: async () => ({ beforeFiles: [], afterFiles: [], fallback: [{ source: '/app/:path*', destination: '/' }] }) }),
  // Лівий нижній кут займає наш dev-індикатор (src/shell/dev-build-indicator.tsx); значок Next — праворуч.
  devIndicators: { position: 'bottom-right' },
  // `@macontrol/contracts` — сирий TS. Скомпільований поруч `*.js` (CommonJS після випадкового tsc) не має перекрити
  // `*.ts`: у браузері він падає з `exports is not defined`. Тому TS раніше за JS.
  webpack: (cfg) => {
    const ext: string[] = cfg.resolve.extensions ?? [];
    cfg.resolve.extensions = ['.tsx', '.ts', ...ext.filter((e) => e !== '.tsx' && e !== '.ts')];
    // `@macontrol/channel` — сирий TS з ESM-імпортами `./x.js` (так його бере й Node): `.js` шукаємо спершу як `.ts`.
    cfg.resolve.extensionAlias = { ...cfg.resolve.extensionAlias, '.js': ['.ts', '.tsx', '.js'] };
    // Драйвер сховища: у бандл іде лише один файл (Upstash fetch на Vercel, ioredis деінде). Локальний експорт аліас не читає.
    cfg.resolve.alias = { ...cfg.resolve.alias, '@store-driver': join(__dirname, STORE_DRIVER_FILE[storeProvider]) };
    return cfg;
  },
};

export default config;
