import { customDurationLabel } from './custom-duration';
import { defineProps, showWhen } from '@macontrol/contracts';
import type { SettingDefinition, SettingValue, UiNode, UiSection, UiTabs } from '@macontrol/contracts';
import type { ModuleContext } from '../types/mac-module';
import { buildSettingNode } from './build-setting-node';
import type { PowerSourceKey } from './setting-power';
import { encodeOptionValue, optionValue } from './setting-codec';

/** `defaults` — вкладка «Налаштування» модуля (значення за замовчуванням); `session` — акордеон сесії (перевизначення). */
export type PowerBlockMode = 'defaults' | 'session';

/** Гілка сесії модуля в AppState: від її фази залежить, чи можна міняти акордеон. */
export type SessionStateBranch = 'awake' | 'sleep';

const POWER_TABS: { id: PowerSourceKey; label: string }[] = [
  { id: 'ac', label: 'Від мережі' },
  { id: 'battery', label: 'Від акумулятора' },
];

/**
 * Блок налаштувань за джерелом живлення — один для вкладки «Налаштування» і для акордеона сесії обох модулів
 * (Awake, Sleeper): сегменти «Від мережі | Від акумулятора» (`tabs` без `setting`, стоїть на поточному джерелі), у
 * кожному — рядки для цього джерела. Налаштування лише від акумулятора (`power: 'battery'`) є тільки в другому.
 * У режимі `session` вузли пишуть перевизначення (`target: 'session'`), значення — діюче для сесії, а під рядком —
 * «<значення за замовчуванням> — за замовчуванням» лише поки значення відрізняється від нього (сервер кладе підпис у стейт).
 */
export function buildPowerSettingsBlock(ctx: ModuleContext, module: string, keys: readonly string[], mode: PowerBlockMode): UiTabs {
  const session = mode === 'session';
  return {
    id: 'power',
    type: 'tabs',
    // Поточне джерело — зі стейту: від живлення сторінка не міняється. Крапка на його вкладці, назва без «· зараз».
    bind: defineProps<UiTabs>({ value: 'mac.power.source', marked: 'mac.power.source' }),
    tabs: POWER_TABS.map(({ id, label }) => ({
      id,
      label,
      children: keys.flatMap((key) => {
        const definition = ctx.settingDefinition(key);
        if (definition.power === 'battery' && id === 'ac') return [];
        return [session ? sessionNode(module, definition, id) : defaultsNode(module, definition, id)];
      }),
    })),
  };
}

/**
 * Акордеон «Розширені налаштування» на сторінці сесії: той самий блок для однієї сесії, згорнутий. Поки сесія йде —
 * сірий з підказкою; без сесії зміни йдуть у наступну, на паузі — у цю.
 */
export function sessionSettingsSection(ctx: ModuleContext, module: string, keys: readonly string[], branch: SessionStateBranch): UiSection {
  return {
    id: 'settings',
    type: 'section',
    title: 'Розширені налаштування',
    modal: { open: 'Відкрити' },
    // Поточне джерело живлення — мітка в шапці модалки поруч із назвою, зі стейту.
    bind: defineProps<UiSection>({ badge: 'mac.view.powerBadge' }),
    locked: {
      when: showWhen(`${branch}.session.phase`, 'running'),
      hint: 'Постав на паузу, щоб змінити',
    },
    children: [buildPowerSettingsBlock(ctx, module, keys, 'session')],
  };
}

/** «15% — за замовчуванням»: підпис значення модуля для джерела. */
export function defaultHint(definition: SettingDefinition, value: SettingValue): string {
  return `${valueLabel(definition, value)} — за замовчуванням`;
}

/** id вузла: `power: 'both'` стоїть у обох сегментах, тож id з джерелом; `battery` — лише в одному. Налаштування без `power` — теж. */
function nodeId(definition: SettingDefinition, power: PowerSourceKey): string {
  return definition.power === 'battery' ? definition.key : `${definition.key}.${power}`;
}

function defaultsNode(module: string, definition: SettingDefinition, power: PowerSourceKey): UiNode {
  return buildSettingNode(module, definition, { id: nodeId(definition, power), power });
}

function sessionNode(module: string, definition: SettingDefinition, power: PowerSourceKey): UiNode {
  return buildSettingNode(module, definition, { id: nodeId(definition, power), power, target: 'session' });
}

function valueLabel(definition: SettingDefinition, value: SettingValue): string {
  if (definition.type === 'switch') return value === true ? 'Так' : 'Ні';
  if (definition.type === 'text') return String(value);
  if (definition.type === 'time') return String(value);
  const option = definition.options.find((option) => optionValue(definition, option) === value);
  if (option) return option.label;
  const variant = definition.custom?.variant;
  if (variant && typeof value === 'number') return variant.kind === 'number' ? `${value}${variant.unit}` : customDurationLabel(value);
  return encodeOptionValue(value);
}
