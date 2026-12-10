// tsc уже вписав метадані декораторів, тож esbuild лише склеює все в один файл для Mac-аппки.
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Необов'язкові пакети Nest, які він підтягує лише якщо вони встановлені.
const optional = [
  '@nestjs/microservices', '@nestjs/microservices/*', '@nestjs/websockets', '@nestjs/websockets/*',
  'class-validator', 'class-transformer', 'class-transformer/storage', '@fastify/static', '@nestjs/platform-fastify',
];

/**
 * `@my-nestjs-kit/<pkg>` (TEMP shims in src/my-nestjs-kit) → скомпільований `dist/tsc/my-nestjs-kit/<pkg>`.
 * Лише перелічені пакети: wildcard зіпсував би встановлений `@my-nestjs-kit/sqlite`, який esbuild бере з
 * node_modules (скомпільований dist з метаданими декораторів) і вклеює в agent.cjs.
 */
const kitShimPackages = ['nodes'];
const kitShim = {
  name: 'my-nestjs-kit-shim',
  setup(builder) {
    builder.onResolve({ filter: /^@my-nestjs-kit\/(nodes)$/ }, (args) => {
      const pkg = args.path.slice('@my-nestjs-kit/'.length);
      if (!kitShimPackages.includes(pkg)) return undefined;
      const file = resolve('dist/tsc/my-nestjs-kit', pkg, 'index.js');
      if (!existsSync(file)) return { errors: [{ text: `kit shim not compiled: ${args.path}` }] };
      return { path: file };
    });
  },
};

await build({
  entryPoints: ['dist/tsc/main.js'],
  bundle: true,
  platform: 'node',
  target: 'node26',
  format: 'cjs',
  outfile: 'dist/agent.cjs',
  external: optional,
  plugins: [kitShim],
  legalComments: 'none',
  // node-fetch у Telegraf перевіряє signal за іменем класу; без keepNames esbuild перейменовує AbortSignal.
  keepNames: true,
  logLevel: 'warning',
});
console.log('bundled dist/agent.cjs');
