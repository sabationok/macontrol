import type { ManifestCheck } from './manifest-check.types';

export const checkStats: ManifestCheck = (module, fail) => {
  const { stats } = module;
  if (!stats) return;
  const pageOwner = module.navigation === false && module.parent ? module.parent : module.id;
  if (stats.page !== pageOwner && !stats.page.startsWith(`${pageOwner}.`)) fail(`сторінка статистики "${stats.page}" має починатись з id модуля`);
  const chartIds = stats.charts.map((chart) => chart.id);
  if (new Set(chartIds).size !== chartIds.length) fail('id графіка статистики задекларовано двічі');
  for (const chart of stats.charts) {
    if (!chart.id.startsWith(`${stats.page}-`)) fail(`id графіка "${chart.id}" має починатись з id сторінки "${stats.page}"`);
    const namespace = stats.namespaces.find((item) => item.id === chart.namespace);
    if (!namespace) {
      fail(`графік "${chart.id}" читає незадекларований namespace "${chart.namespace}"`);
      continue;
    }
    const declared = new Set((chart.by === 'value' ? namespace.values : namespace.statuses).map((item) => item.key));
    const unknown = (chart.keys ?? []).find((key) => !declared.has(key));
    if (unknown !== undefined) fail(`графік "${chart.id}" показує незадекларований ключ "${unknown}"`);
  }
};
