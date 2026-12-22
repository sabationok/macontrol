import type { SettingDefinition, SettingValue, UiSelectCustomVariant } from '@macontrol/contracts';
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
      // Options of a dict select are data, so a stored choice that is not in sight now (a device «не видно») stays valid.
      if (definition.dict && typeof value === 'string') return true;
      return !!definition.custom && isCustomValue(definition.custom.variant, value);
  }
}

function isCustomValue(variant: UiSelectCustomVariant, value: SettingValue): boolean {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < variant.min || value > variant.max) return false;
  return variant.kind !== 'duration' || value % variant.step === 0;
}
