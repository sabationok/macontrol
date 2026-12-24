import { isValidSettingValue } from '../is-valid-setting-value';
import { optionValue } from '../setting-codec';
import { firstDuplicate } from './duplicates';
import type { ManifestCheck } from './manifest-check.types';

export const checkSettings: ManifestCheck = (module, fail) => {
  const duplicate = firstDuplicate(module.settings.map((setting) => setting.key));
  if (duplicate !== undefined) fail(`ключ налаштування "${duplicate}" задекларовано двічі`);
  for (const setting of module.settings) {
    if (!setting.key || setting.key.startsWith(`${module.id}.`)) fail(`ключ налаштування "${setting.key}" має бути непорожнім і без префікса модуля`);
    if (!isValidSettingValue(setting, setting.default)) fail(`налаштування "${setting.key}" має хибне значення за замовчуванням`);
    if (setting.type !== 'select') continue;
    const values = setting.options.map((option) => optionValue(setting, option));
    if (firstDuplicate(values) !== undefined) fail(`налаштування "${setting.key}": значення варіантів повторюються`);
    if (setting.dict && !setting.dict.startsWith(`${module.id}.`)) fail(`довідник "${setting.dict}" налаштування "${setting.key}" має починатись з id модуля`);
  }
};
