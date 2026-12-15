'use client';

import type { ReactNode } from 'react';
import { ButtonGroup, Slider } from '@sabationok/umbra-ui';
import { setTimerPrefs, useTimerPrefs, type TimerSoundKind, type TimerStyle } from './timer-prefs';

/** Секція «Таймер» на вкладці «Налаштування › Вигляд», після «Скла»: як таймер сесії рахує і звучить у цьому клієнті. */
const STYLE_OPTIONS: { value: TimerStyle; label: string }[] = [
  { value: 'off', label: 'Просто' },
  { value: 'roll', label: 'Вкочування' },
  { value: 'flip', label: 'Картки' },
];
const SOUND_OPTIONS: { value: TimerSoundKind; label: string }[] = [
  { value: 'off', label: 'Вимк.' },
  { value: 'tick', label: 'Тік' },
  { value: 'clack', label: 'Клац' },
  { value: 'soft', label: 'Мʼякий' },
];
const SECONDS_OPTIONS = [
  { value: '30', label: '30 с' },
  { value: '60', label: '1 хв' },
];

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="u-row">
      <div className="u-row-text">
        <span className="u-row-label">{label}</span>
        {hint ? <span className="u-row-hint">{hint}</span> : null}
      </div>
      <div className="u-row-control">{children}</div>
    </div>
  );
}

export function TimerSection() {
  const timer = useTimerPrefs();
  return (
    <section className="u-section">
      <div className="u-section-head">
        <h3>Таймер</h3>
      </div>
      <div className="u-panel">
        <Row label="Анімація" hint="Як міняються цифри відліку">
          <ButtonGroup value={timer.style} options={STYLE_OPTIONS} onChange={(next) => setTimerPrefs({ style: next as TimerStyle })} />
        </Row>
        <Row label="Звук" hint="Навели курсор або клікнули по таймеру — він тікає, потім сам замовкає">
          <ButtonGroup value={timer.sound} options={SOUND_OPTIONS} onChange={(next) => setTimerPrefs({ sound: next as TimerSoundKind })} />
        </Row>
        {timer.sound !== 'off' ? (
          <>
            <Row label="Скільки грати">
              <ButtonGroup value={String(timer.seconds)} options={SECONDS_OPTIONS} onChange={(next) => setTimerPrefs({ seconds: next === '60' ? 60 : 30 })} />
            </Row>
            <Row label="Гучність">
              <Slider value={Math.round(timer.volume * 100)} min={0} max={100} label="Гучність" onChange={(v) => setTimerPrefs({ volume: v / 100 })} onCommit={() => {}} />
            </Row>
          </>
        ) : null}
      </div>
    </section>
  );
}
