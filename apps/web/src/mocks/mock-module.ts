// TODO(cleanup): прибрати разом з усією папкою `mocks/`, коли нові екрани прийдуть із сервера.
import { readStatePath, type AppState, type StatePatchOp, type UiModuleInfo, type UiNode, type UiNotify, type UiPage } from '@macontrol/contracts';

/**
 * Фабрика мок-сторінок одного модуля в режимі прев'ю. Лише сторінки, яких сервер ще не віддає (або віддає старою
 * версією): решта модуля лишається живою з сервера. `module` — лише для модуля, якого на сервері ще немає зовсім.
 * Сторінка з тим самим id, що й на сервері, замінює серверну на своєму місці.
 */
export interface MockModule {
  moduleId: string;
  module: UiModuleInfo;
  /** Лише цілком нові сторінки. Будуються щоразу заново: відлік і «зараз» рахуються від поточного часу. */
  pages?: (now: Date) => UiPage[];
  /** Додатки до живих сторінок сервера: сторінку не перемальовуємо, лише доклеюємо нове з позначкою «прев'ю». */
  patches?: PagePatch[];
  /**
   * Мок-API модуля для прев'ю: дія `name` → відповідь, як дав би сервер. Чого тут немає, інтерцептор відхиляє
   * помилкою «не підтримується в прев'ю». Клієнт про прев'ю не знає: стейт приходить патчем, тост — `notify`.
   */
  routes?: Record<string, MockRoute>;
  /**
   * Початковий стейт модуля в прев'ю (як його віддав би сервер): рядки списків, підписи. Сторінки читають його через
   * `show` / `bind`, маршрути міняють патчами. Лягає лише туди, де справжній сервер нічого не має.
   */
  state?: StatePatchOp[];
  /**
   * Статистика модуля з мок-API Vercel (`/api/mock/stats/<name>`): там вона генерується на перший запит і живе в
   * сховищі з TTL. Інтерцептор кладе відповідь у стейт за `path`, вузол бере її через `bind: { props: … }`.
   */
  stats?: MockStat[];
}

export interface MockStat {
  /** Ім'я на мок-API (`src/server/mock/mock-stats.vercel.ts`). */
  name: string;
  path: string;
}

export type MockRoute = (params: Record<string, string | number | boolean>, state: AppState) => MockReply;

/** Відповідь мок-API: статус як у HTTP, зміни стейту і повідомлення. */
export interface MockReply {
  status: 200 | 201 | 202;
  ops?: StatePatchOp[];
  notify?: UiNotify;
}

/** Типова відповідь на форму чи запит, який прев'ю лише приймає: 202 і тост «прийнято». */
export function accepted(title: string, detail?: string): MockReply {
  return { status: 202, notify: { kind: 'success', title, detail } };
}

/** Рядок видно, поки його ключ у стейті модуля `on`; маршрут ховає його, ставлячи `off`. */
export function shownWhenOn(path: string): { show: { path: string; when: string[] } } {
  return { show: { path, when: ['on'] } };
}

/** Скільки записів гілки стейту зараз `on` (для підписів «Правила · 4»). */
export function countOn(state: AppState, path: string, override: Record<string, string> = {}): number {
  const branch = { ...((readStatePath(state, path) as Record<string, unknown> | undefined) ?? {}), ...override };
  return Object.values(branch).filter((v) => v === 'on').length;
}

/**
 * Вставка нових вузлів у живу сторінку сервера. Id — локальні, як їх пише модуль агента (`screen`,
 * `awake.displayOffBattery`); `<сторінка>.` доклеює інтерцептор. Немає серверної сторінки або вузла — вставки немає:
 * прев'ю не вигадує замість сервера того, що він уже малює.
 */
export interface PagePatch {
  pageId: string;
  inserts: PatchInsert[];
}

export interface PatchInsert {
  /** Батько вставки; без поля — корінь сторінки. */
  parent?: string;
  /** Сусід, перед яким / після якого стати; без обох — у кінець батька. */
  before?: string;
  after?: string;
  /** Вставка — нова вкладка в серверному вузлі `tabs` (`parent`): `nodes` — її вміст. */
  tab?: { id: string; label: string };
  nodes: (now: Date) => UiNode[];
}

/** ISO-час через `minutes` хвилин від `now` (від'ємне — у минулому). */
export function at(now: Date, minutes: number): string {
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

/** «17:22» за годинником браузера. */
export function hhmm(iso: string): string {
  return new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
}
