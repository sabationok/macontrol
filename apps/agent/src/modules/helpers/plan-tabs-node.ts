import type { UiNode, UiOption, UiRow } from '@macontrol/contracts';
import type { ModuleContext } from '../types/mac-module';
import { defaultHint } from './power-settings-block';
import { settingKeyFor } from './setting-power';

/** Рядок вибору всередині вкладки: ключ налаштування модуля, підпис і варіанти. */
export interface PlanTabField {
  key: string;
  label: string;
  options: UiOption[];
  /**
   * Перевизначення для сесії, а не значення за замовчуванням: рядок показує діюче значення для поточного джерела
   * живлення і пише `target: 'session'` (тривалість — у чернетку наступної сесії), а під ним — значення модуля.
   */
  session?: boolean;
}

/**
 * Вкладки «Період» | «Час» сесії модуля (Awake, таймер сну). Вкладка пише `<module>.mode`,
 * від неї залежить, що запустить «Старт»: тривалість чи час доби.
 */
export function planTabsNode(ctx: ModuleContext, module: string, period: PlanTabField, time: PlanTabField): UiNode {
  const row = (field: PlanTabField): UiRow => {
    if (!field.session) {
      return {
        id: `plan-${field.key}`,
        type: 'row',
        label: field.label,
        control: { type: 'select', value: ctx.setting<string>(field.key), options: field.options, setting: { module, key: field.key } },
      };
    }
    const definition = ctx.settingDefinition(field.key);
    return {
      id: `plan-${field.key}`,
      type: 'row',
      label: field.label,
      hint: defaultHint(definition, ctx.settingFor(field.key)),
      control: {
        type: 'select',
        value: String(ctx.sessionSetting(field.key)),
        options: field.options,
        setting: { module, key: settingKeyFor(definition, ctx.power), target: 'session' },
      },
    };
  };
  return {
    id: 'plan',
    type: 'tabs',
    value: ctx.setting<string>('mode'),
    setting: { module, key: 'mode' },
    tabs: [
      { id: 'period', label: 'Період', children: [row(period)] },
      { id: 'time', label: 'Час', children: [row(time)] },
    ],
  };
}
