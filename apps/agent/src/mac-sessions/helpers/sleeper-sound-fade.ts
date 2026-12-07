import { FADE_RESTORE_AFTER_SLEEP_MS, FADE_TICK_MS, FADE_USER_TOLERANCE, FADE_WINDOW_MS } from '../constants/mac-sessions';

/** Що потрібно стишуванню від сервера: поточна гучність, чи увімкнено, примітив `volume` воркера і журнал. */
export interface SleeperSoundFadeDeps {
  volume(): number | null;
  enabled(): boolean;
  setVolume(volume: number): Promise<{ ok: boolean; error?: string }>;
  log(text: string): void;
}

/**
 * «Стишувати звук наприкінці» таймера Sleeper: останні FADE_WINDOW_MS гучність рівно спадає до нуля, а коли таймер
 * скінчився, скасований чи на паузі — повертається, як була. Mac засинає за подією воркера: тоді гучність повертаємо
 * із затримкою (таймер Node стоїть, поки Mac спить), щоб музика не гримнула перед сном. Підкрутив гучність сам —
 * стишування на цей таймер зупиняється і нічого не повертає.
 */
export class SleeperSoundFade {
  private _sleepAt: number | null = null;
  private _timer: NodeJS.Timeout | null = null;
  /** Гучність до стишування; null — ще не стишували. */
  private _from: number | null = null;
  private _sent: number | null = null;
  private _userTook = false;

  constructor(private readonly _deps: SleeperSoundFadeDeps) {}

  /** Таймер іде до `sleepAt` (ISO) або його немає / він на паузі (null). Новий кінець — нове стишування. */
  sync(sleepAt: string | null) {
    const next = sleepAt ? Date.parse(sleepAt) : null;
    if (next === this._sleepAt) return;
    this._sleepAt = next;
    if (next === null) return this._end(0);
    this._userTook = false;
    if (!this._timer) {
      this._timer = setInterval(() => void this._tick(), FADE_TICK_MS);
      this._timer.unref();
    }
    void this._tick();
  }

  /** Mac засинає з кінцем таймера: гучність повернути вже після сну. */
  endWithSleep() {
    this._sleepAt = null;
    this._end(FADE_RESTORE_AFTER_SLEEP_MS);
  }

  dispose() {
    this._stopTimer();
  }

  private async _tick() {
    if (this._sleepAt === null || this._userTook) return;
    const left = this._sleepAt - Date.now();
    if (left > FADE_WINDOW_MS || left <= 0) return;
    if (!this._deps.enabled()) return this._restore(this._take());
    const current = this._deps.volume();
    if (current === null) return;
    if (this._sent !== null && Math.abs(current - this._sent) > FADE_USER_TOLERANCE) {
      this._userTook = true;
      this._from = null;
      this._sent = null;
      return this._deps.log('Sleeper: гучність змінили вручну, стишування зупинено');
    }
    if (this._from === null) {
      if (current === 0) return;
      this._from = current;
    }
    const target = Math.round((this._from * left) / FADE_WINDOW_MS);
    if (target === this._sent) return;
    this._sent = target;
    const result = await this._deps.setVolume(target);
    if (!result.ok) this._deps.log(`Sleeper: не вдалося стишити звук: ${result.error ?? 'воркер не відповів'}`);
  }

  private _end(delayMs: number) {
    this._stopTimer();
    const from = this._take();
    if (from === null) return;
    if (delayMs <= 0) return void this._restore(from);
    setTimeout(() => void this._restore(from), delayMs).unref();
  }

  /** Гучність до стишування, і стишування скинуто. */
  private _take(): number | null {
    const from = this._from;
    this._from = null;
    this._sent = null;
    return from;
  }

  private async _restore(from: number | null) {
    if (from === null) return;
    const result = await this._deps.setVolume(from);
    if (!result.ok) this._deps.log(`Sleeper: гучність не повернуто: ${result.error ?? 'воркер не відповів'}`);
  }

  private _stopTimer() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
  }
}
