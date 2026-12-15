import { useEffect, useState } from 'react';
import type { JsonBlockLabels } from '@sabationok/umbra-ui';

const JSON_TEXT_SCALE_KEY = 'macontrol:json.textScale';

/** Підписи блока JSON; порожній вміст і «немає шляху» задає вузол чи цей список. */
export const JSON_LABELS: Partial<JsonBlockLabels> = {
  path: 'Шлях',
  search: 'Шукати',
  clear: 'Очистити',
  settings: 'Налаштування',
  view: 'Вигляд',
  tree: 'Дерево',
  text: 'Текст',
  textSize: 'Текст',
  smaller: 'Менше',
  bigger: 'Більше',
  copy: 'Копіювати JSON',
  fullScreen: 'На весь екран',
  collapse: 'Згорнути',
  noPath: 'Немає такого шляху',
  copyValue: 'Копіювати значення',
  copyPath: 'Копіювати шлях',
};

/** Розмір тексту переглядача JSON: вибір пристрою, 80–160, за замовчуванням 100. */
export function useJsonTextScale(): [number, (percent: number) => void] {
  const [scale, setScale] = useState(100);
  useEffect(() => {
    const saved = Number(localStorage.getItem(JSON_TEXT_SCALE_KEY));
    if (Number.isFinite(saved) && saved >= 80 && saved <= 160) setScale(saved);
  }, []);
  return [
    scale,
    (percent) => {
      if (!Number.isFinite(percent) || percent < 80 || percent > 160) return;
      setScale(percent);
      localStorage.setItem(JSON_TEXT_SCALE_KEY, String(percent));
    },
  ];
}
