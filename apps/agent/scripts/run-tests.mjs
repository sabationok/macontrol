// Тести (`test/*.test.ts`) імпортують `src` без розширень: збираємо кожен esbuild-ом у тимчасову теку в node_modules (щоб резолвилися пакети) і запускаємо `node --test`.
import { build } from 'esbuild';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const channelRequire = createRequire(fileURLToPath(new URL('../../../packages/channel/package.json', import.meta.url)));
const dir = mkdtempSync(join('node_modules', '.agent-tests-'));
try {
  const entries = readdirSync('test').filter((f) => f.endsWith('.test.ts')).map((f) => join('test', f));
  await build({
    entryPoints: entries,
    outdir: dir,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outExtension: { '.js': '.cjs' },
    packages: 'external',
    // The workspace packages (contracts, channel) export TypeScript with extensionless imports.
    plugins: [{
      name: 'workspace-contracts',
      setup(build) {
        build.onResolve({ filter: /^@macontrol\/contracts$/ }, () => ({
          path: fileURLToPath(new URL('../../../packages/contracts/src/index.ts', import.meta.url)),
        }));
        build.onResolve({ filter: /^@macontrol\/channel$/ }, () => ({
          path: fileURLToPath(new URL('../../../packages/channel/src/index.ts', import.meta.url)),
        }));
        // Залежності channel лежать у його власному node_modules: збираємо їх у тест, а не лишаємо external.
        build.onResolve({ filter: /^@noble\// }, (args) => ({ path: channelRequire.resolve(args.path) }));
      },
    }],
    logLevel: 'warning',
  });
  const files = readdirSync(dir).map((f) => resolve(dir, f));
  process.exitCode = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' }).status ?? 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
