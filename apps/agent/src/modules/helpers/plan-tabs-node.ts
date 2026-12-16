import type { UiIcon, UiInput, UiNode, UiOption, UiRow, UiSelectCustom } from '@macontrol/contracts';

/** Рядок вибору всередині вкладки: ключ налаштування модуля, підпис і варіанти. */
export interface PlanTabBase {
  key: string;
  label: string;
  /** Плитка іконки тримає висоту рядка: підпис значення під назвою зʼявляється без стрибка (owner, 2026-12-10). */
  icon: UiIcon;
}

/** Рядок вибору зі списку варіантів («Період»). */
export interface PlanTabField extends PlanTabBase {
  options: UiOption[];
  /** Пункт «Свій…» — той самий, що в опису налаштування. */
  custom?: UiSelectCustom;
  /**
   * Перевизначення для сесії, а не значення за замовчуванням: рядок показує діюче значення для поточного джерела
   * живлення і пише `target: 'session'` (тривалість — у чернетку наступної сесії), а під ним — значення модуля.
   */
  session?: boolean;
}

/** Рядок часу доби `HH:MM` («Час»): поле часу без варіантів. */
export type PlanTabTimeField = PlanTabBase;

/**
 * Вкладки «Період» | «Час» сесії модуля (Awake, таймер сну). Вкладка пише `<module>.mode`,
 * від неї залежить, що запустить «Старт»: тривалість чи час доби.
 */
export function planTabsNode(module: string, period: PlanTabField, time: PlanTabTimeField): UiNode {
  // Значення рядків і вкладки контроли читають зі стейту за своїм `setting` (owner, 2026-12-05).
  const row = (field: PlanTabField): UiRow => ({
    id: `plan.${field.key}`,
    type: 'row',
    label: field.label,
    icon: field.icon,
    control: {
      type: 'select',
      options: field.options,
      ...(field.custom ? { custom: field.custom } : {}),
      // Сесія: діюче значення для поточного джерела живлення, підпис — значення модуля.
      setting: field.session ? { module, key: field.key, target: 'session', power: 'current' } : { module, key: field.key },
    },
  });
  const timeRow = (field: PlanTabTimeField): UiInput => ({
    id: `plan.${field.key}`,
    type: 'input',
    kind: 'time',
    module,
    key: field.key,
    label: field.label,
    icon: field.icon,
    confirmLabel: 'Зберегти',
  });
  return {
    id: 'plan',
    type: 'tabs',
    setting: { module, key: 'draft.mode' },
    tabs: [
      { id: 'duration', label: 'Період', children: [row(period)] },
      { id: 'until', label: 'Час', children: [timeRow(time)] },
    ],
  };
}
