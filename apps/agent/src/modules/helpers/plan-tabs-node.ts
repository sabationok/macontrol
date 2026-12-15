import type { UiIcon, UiNode, UiOption, UiRow } from '@macontrol/contracts';

/** Рядок вибору всередині вкладки: ключ налаштування модуля, підпис і варіанти. */
export interface PlanTabField {
  key: string;
  label: string;
  /** Плитка іконки тримає висоту рядка: підпис значення під назвою зʼявляється без стрибка (owner, 2026-12-10). */
  icon: UiIcon;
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
export function planTabsNode(module: string, period: PlanTabField, time: PlanTabField): UiNode {
  // Значення рядків і вкладки контроли читають зі стейту за своїм `setting` (owner, 2026-12-05).
  const row = (field: PlanTabField): UiRow => ({
    id: `plan.${field.key}`,
    type: 'row',
    label: field.label,
    icon: field.icon,
    control: {
      type: 'select',
      options: field.options,
      // Сесія: діюче значення для поточного джерела живлення, підпис — значення модуля.
      setting: field.session ? { module, key: field.key, target: 'session', power: 'current' } : { module, key: field.key },
    },
  });
  return {
    id: 'plan',
    type: 'tabs',
    setting: { module, key: 'draft.mode' },
    tabs: [
      { id: 'duration', label: 'Період', children: [row(period)] },
      { id: 'until', label: 'Час', children: [row(time)] },
    ],
  };
}
