// TODO(cleanup): прибрати разом з усією папкою `mocks/`, коли в прев'ю буде свій сервер.
import { readStatePath } from '@macontrol/contracts';
import { accepted, type MockModule, type MockReply } from './mock-module';

/** Як у сервера (`traffic.bot.ts`): назва мережі до 40 символів. */
const MAX_NETWORK_NAME = 40;

/** Вибір у select мережі: лягає в стейт там, звідки select його читає (`traffic.view.networks.<id>.<поле>`). */
function choose(params: Record<string, unknown>, field: 'kind' | 'cost', title: string): MockReply {
  if (typeof params.value !== 'string') return { status: 200 };
  return { status: 200, ops: [{ path: `traffic.view.networks.${params.id}.${field}`, value: params.value }], notify: { kind: 'success', title } };
}

/**
 * Мережі з «Трафік → Мережі» в прев'ю: сторінки мереж живі з сервера, тут — відповіді на їхні дії. Назва лягає в
 * стейт там, звідки її беруть рядок «Назва» (`traffic.view.networks.<id>.name`) і форма (`…own`); вид і вартість — туди, звідки їх читає select.
 */
export const previewNetworksMock: MockModule = {
  moduleId: 'traffic',
  module: { id: 'traffic', title: 'Трафік', icon: { symbol: 'arrow.up.arrow.down', tone: 'green' }, permissions: [] },
  routes: {
    renameNetwork: (params, state) => {
      const path = `traffic.view.networks.${params.id}.name`;
      const name = typeof params.name === 'string' ? params.name.trim().slice(0, MAX_NETWORK_NAME) : '';
      if (!name) return accepted('Назва як у Wi-Fi', "У прев'ю лишається попередня назва.");
      if (readStatePath(state, path) === name) return { status: 200 };
      const own = { path: `traffic.view.networks.${params.id}.own`, value: name };
      return { status: 200, ops: [{ path, value: name }, own, { path: `traffic.view.networks.${params.id}.nameHint`, value: '' }], notify: { kind: 'success', title: 'Назву змінено' } };
    },
    setNetworkKind: (params) => choose(params, 'kind', 'Вид змінено'),
    setNetworkCost: (params) => choose(params, 'cost', 'Вартість змінено'),
  },
};
