import { firstDuplicate } from './duplicates';
import type { ManifestCheck } from './manifest-check.types';

export const checkData: ManifestCheck = (module, fail) => {
  const names = (module.data ?? []).map((source) => source.name);
  const duplicate = firstDuplicate(names);
  if (duplicate !== undefined) fail(`джерело даних "${duplicate}" задекларовано двічі`);
  for (const name of names) if (name.split('.').some((segment) => !segment)) fail(`ім'я джерела даних "${name}" має бути шляхом без порожніх сегментів`);
};
