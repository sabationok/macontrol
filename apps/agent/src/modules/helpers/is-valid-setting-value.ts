import type { SettingDefinition, SettingValue } from '@macontrol/contracts';
import { optionValue } from './setting-codec';

/** Тип значення відповідає опису: bool для switch, рядок для text, декодований варіант для select. */
export function isValidSettingValue(definition: SettingDefinition, value: SettingValue): boolean {
  switch (definition.type) {
    case 'switch':
      return typeof value === 'boolean';
    case 'text':
      return typeof value === 'string';
    case 'select':
      return definition.options.some((option) => optionValue(definition, option) === value);
  }
}
