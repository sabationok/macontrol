import type { SettingDefinition, SettingValue } from '@macontrol/contracts';
import { optionValue } from './setting-codec';

/** Тип значення відповідає опису: bool для switch, рядок для text, декодований варіант для select. */
export function isValidSettingValue(definition: SettingDefinition, value: SettingValue): boolean {
  switch (definition.type) {
    case 'switch':
      return typeof value === 'boolean';
    case 'text':
      return typeof value === 'string';
    case 'time':
      return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    case 'select':
      if (definition.options.some((option) => optionValue(definition, option) === value)) return true;
      return !!definition.custom && typeof value === 'number' && Number.isInteger(value)
        && value >= definition.custom.min && value <= definition.custom.max;
  }
}
