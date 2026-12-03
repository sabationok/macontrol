// TODO(cleanup): прибрати разом з усією папкою `mocks/`, коли нові екрани прийдуть із сервера.
import type { UiModuleInfo, UiNode, UiPage } from '@macontrol/contracts';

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
