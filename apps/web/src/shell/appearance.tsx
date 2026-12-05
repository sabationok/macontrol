'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Check, ImagePlus, Link2 } from 'lucide-react';
import { Button, Segmented, TextInput } from '@/ui/primitives';

/**
 * Тема — налаштування цього клієнта, сервер про неї не знає (власник вирішив 2026-11-27: окремо в кожному клієнті).
 * Значення лежить у localStorage; до першого малювання його ставить THEME_BOOT_SCRIPT (theme-boot.ts) у layout.tsx.
 */
import {
  ACCENT_KEY,
  ACCENTS,
  DEFAULT_THEME,
  DEFAULT_WALLPAPER,
  THEME_COLOR,
  THEME_KEY,
  WALLPAPER_KEY,
  WALLPAPER_PHOTO_KEY,
  WALLPAPERS,
  applyAppearanceNow,
  type ThemeChoice,
} from './theme-boot';

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Системна' },
  { value: 'light', label: 'Світла' },
  { value: 'dark', label: 'Темна' },
];

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'system' || saved === 'light' || saved === 'dark' ? saved : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function applyTheme(choice: ThemeChoice) {
  const resolved = choice === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : choice;
  document.documentElement.dataset.theme = resolved;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEME_COLOR[resolved]);
}

function useThemeChoice() {
  const [choice, setChoice] = useState<ThemeChoice>(DEFAULT_THEME);
  useEffect(() => setChoice(readChoice()), []);
  useEffect(() => {
    if (choice !== 'system') return;
    const media = matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyTheme('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [choice]);
  const change = (next: ThemeChoice) => {
    setChoice(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
    applyTheme(next);
  };
  return [choice, change] as const;
}

interface AppearanceChoice {
  wallpaper: string;
  photo: string | null;
  accent: string | null;
}

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** Шпалера й акцент: так само лише в цьому браузері; до першого малювання їх ставить той самий THEME_BOOT_SCRIPT. */
function useAppearanceChoice() {
  const [value, setValue] = useState<AppearanceChoice>({ wallpaper: DEFAULT_WALLPAPER, photo: null, accent: null });
  // Останній вибір у ref: дві зміни підряд (фон, потім колір) не затирають одна одну старим значенням.
  const latest = useRef(value);
  useEffect(() => {
    latest.current = { wallpaper: read(WALLPAPER_KEY) ?? DEFAULT_WALLPAPER, photo: read(WALLPAPER_PHOTO_KEY), accent: read(ACCENT_KEY) };
    setValue(latest.current);
  }, []);
  const change = (patch: Partial<AppearanceChoice>): string | null => {
    const next = { ...latest.current, ...patch };
    try {
      localStorage.setItem(WALLPAPER_KEY, next.wallpaper);
      if (next.photo) localStorage.setItem(WALLPAPER_PHOTO_KEY, next.photo);
      else localStorage.removeItem(WALLPAPER_PHOTO_KEY);
      if (next.accent) localStorage.setItem(ACCENT_KEY, next.accent);
      else localStorage.removeItem(ACCENT_KEY);
    } catch {
      return 'Браузер не дав зберегти: забагато даних. Спробуй менше фото.';
    }
    latest.current = next;
    setValue(next);
    applyAppearanceNow(next.wallpaper, next.photo, next.accent);
    return null;
  };
  return [value, change] as const;
}

/** Своє фото зменшуємо в браузері до ширини екрана й JPEG, щоб влізло в localStorage; на сервер воно не йде. */
async function downscalePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

function WallpaperPicker({ value, change }: { value: AppearanceChoice; change: (patch: Partial<AppearanceChoice>) => string | null }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const savedLink = value.wallpaper.startsWith('url:') ? value.wallpaper.slice(4) : '';
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setLink(savedLink), [savedLink]);

  const pick = (patch: Partial<AppearanceChoice>) => setError(change(patch));
  const applyLink = () => {
    const url = link.trim();
    if (!/^https:\/\/\S+$/i.test(url)) return setError('Потрібне посилання https:// на картинку.');
    pick({ wallpaper: `url:${url}` });
  };
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      pick({ wallpaper: 'own', photo: await downscalePhoto(file) });
    } catch {
      setError('Не вдалося прочитати фото.');
    }
  };

  return (
    <>
      <div className="s-wp-grid">
        {WALLPAPERS.map((w) => (
          <button key={w.id} type="button" className="s-wp" aria-pressed={value.wallpaper === w.id} onClick={() => pick({ wallpaper: w.id })}>
            <span className="s-wp-img" style={{ backgroundImage: `url("${w.thumb}")` }} />
            <span className="s-wp-cap">
              {w.label}
              {value.wallpaper === w.id ? <Check size={12} /> : null}
            </span>
          </button>
        ))}
        <button type="button" className="s-wp" data-kind="none" aria-pressed={value.wallpaper === 'none'} onClick={() => pick({ wallpaper: 'none' })}>
          <span className="s-wp-img">чорний</span>
          <span className="s-wp-cap">
            Без фону
            {value.wallpaper === 'none' ? <Check size={12} /> : null}
          </span>
        </button>
        <button
          type="button"
          className="s-wp"
          data-kind="own"
          aria-pressed={value.wallpaper === 'own'}
          onClick={() => (value.photo && value.wallpaper !== 'own' ? pick({ wallpaper: 'own' }) : fileRef.current?.click())}
        >
          <span className="s-wp-img" style={value.photo ? { backgroundImage: `url("${value.photo}")` } : undefined}>
            {value.photo ? null : (
              <>
                <ImagePlus size={16} /> Своє фото
              </>
            )}
          </span>
          <span className="s-wp-cap">
            {value.photo ? 'Своє фото' : 'JPG, PNG, WebP'}
            {value.wallpaper === 'own' ? <Check size={12} /> : null}
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      </div>
      <div className="s-wp-link">
        <Link2 size={14} />
        <TextInput placeholder="Або посилання на картинку: https://…" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && applyLink()} />
        <Button onClick={applyLink} disabled={!link.trim() || link.trim() === savedLink}>
          Поставити
        </Button>
        {value.photo && value.wallpaper === 'own' ? (
          <Button variant="ghost" onClick={() => fileRef.current?.click()}>
            Інше фото
          </Button>
        ) : null}
      </div>
      {error ? <div className="s-wp-error">{error}</div> : null}
    </>
  );
}

function AccentPicker({ value, change }: { value: string | null; change: (accent: string | null) => void }) {
  return (
    <div className="s-swatches" role="radiogroup" aria-label="Акцентний колір">
      {ACCENTS.map((color, i) => {
        const on = i === 0 ? !value : value === color;
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={i === 0 ? 'Помаранчевий (як у темі)' : color}
            className="s-swatch"
            style={{ ['--sw' as string]: color }}
            onClick={() => change(i === 0 ? null : color)}
          />
        );
      })}
    </div>
  );
}

/** Секція «Вигляд» першою на сторінці «Налаштування»: розмітка та сама, що в серверних секцій (u-section / u-row). */
export function AppearanceSection() {
  const [choice, change] = useThemeChoice();
  const [look, changeLook] = useAppearanceChoice();
  return (
    <section className="u-section">
      <div className="u-section-head">
        <h3>Вигляд</h3>
      </div>
      <div className="u-panel">
        <div className="u-row">
          <div className="u-row-text">
            <span className="u-row-label">Тема</span>
          </div>
          <div className="u-row-control">
            <Segmented value={choice} options={OPTIONS} onChange={(next) => change(next as ThemeChoice)} />
          </div>
        </div>
        <div className="u-row">
          <div className="u-row-text">
            <span className="u-row-label">Акцентний колір</span>
            <span className="u-row-hint">Перемикачі, вкладки і позначки</span>
          </div>
          <div className="u-row-control">
            <AccentPicker value={look.accent} change={(accent) => changeLook({ accent })} />
          </div>
        </div>
        <div className="u-row s-wp-row">
          <div className="u-row-text">
            <span className="u-row-label">Фон</span>
            <span className="u-row-hint">Лише в цьому браузері. Своє фото не йде на сервер.</span>
          </div>
          <WallpaperPicker value={look} change={changeLook} />
        </div>
      </div>
    </section>
  );
}
