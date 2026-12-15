import devBuild from '../generated/dev-build.json';

/**
 * Версія цієї збірки Web UI з її власного паспорта (`pnpm gen:dev-build` пише його перед dev / build; копія —
 * `public/build-info.json`, її читає сервер і будь-хто за адресою збірки). Не версія сервера: Vercel і Mac можуть
 * віддавати різні збірки.
 */
const number = devBuild.buildNumber ? ` (${devBuild.buildNumber})` : '';
const commit = devBuild.git?.commit ? ` · ${devBuild.git.commit}` : '';

export const WEB_BUILD_LABEL = `Web UI ${devBuild.version}${number}${commit}`;
