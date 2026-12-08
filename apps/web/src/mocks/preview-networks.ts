// TODO(cleanup): прибрати разом з усією папкою `mocks/`, коли в прев'ю буде свій сервер.
import { readStatePath } from '@macontrol/contracts';
import { accepted, type MockModule } from './mock-module';

/** Як у сервера (`traffic.bot.ts`): назва мережі до 40 символів. */
const MAX_NETWORK_NAME = 40;

/**
 * Мережі з «Трафік → Мережі» в прев'ю: сторінки мереж живі з сервера, тут — відповіді на їхні дії. Назва лягає в
 * стейт там, звідки її бере рядок «Назва» (`live.traffic.network<id>Name`); вид і «дорога» select показує сам.
 * Довіра — лише з аппки на Mac, у вебі кнопка сіра, маршруту нема.
 */
export const previewNetworksMock: MockModule = {
  moduleId: 'traffic',
  module: { id: 'traffic', title: 'Трафік', icon: { symbol: 'arrow.up.arrow.down', tone: 'green' }, permissions: [] },
  routes: {
    renameNetwork: (params, state) => {
      const path = `live.traffic.network${params.id}Name`;
      const name = typeof params.name === 'string' ? params.name.trim().slice(0, MAX_NETWORK_NAME) : '';
      if (!name) return accepted('Назва як у Wi-Fi', "У прев'ю лишається попередня назва.");
      if (readStatePath(state, path) === name) return { status: 200 };
      return { status: 200, ops: [{ path, value: name }], notify: { kind: 'success', title: 'Назву змінено' } };
    },
    setNetworkKind: () => ({ status: 200, notify: { kind: 'success', title: 'Вид змінено' } }),
    setNetworkCostly: () => ({ status: 200, notify: { kind: 'success', title: '«Дорога» змінено' } }),
  },
};
