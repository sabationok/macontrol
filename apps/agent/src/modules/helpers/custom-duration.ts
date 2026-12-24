import type { UiSelectCustom } from '@macontrol/contracts';

/** «Свій…» у виборі тривалості Awake і Sleeper: 5 хв – 24 год із кроком 5 хв. */
export const CUSTOM_DURATION: UiSelectCustom = {
  label: 'Свій…',
  title: 'Своя тривалість',
  field: 'Тривалість',
  variant: { kind: 'duration', min: 5, max: 1440, step: 5 },
};

/** Підпис власної тривалості у хвилинах: «2 год 35 хв», «3 год», «45 хв». */
export function customDurationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} год` : '', rest || !hours ? `${rest} хв` : ''].filter(Boolean).join(' ');
}
