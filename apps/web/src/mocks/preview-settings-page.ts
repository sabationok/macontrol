// TODO(cleanup): прибрати разом з усією папкою `mocks/`, коли нові екрани прийдуть із сервера.
import type { MockModule } from './mock-module';

/** Id вкладки «Прев'ю» «Налаштувань»: її вміст (`PreviewSection`) малює клієнт за цим id. */
export const SETTINGS_PREVIEW_PAGE_ID = 'settings-preview';

/**
 * Вкладка «Прев'ю» на «Налаштуваннях» stage preview. Справжній сервер про прев'ю не знає, тому сторінку в індекс дає
 * інтерцептор, як дав би сервер прев'ю: назва звідси, вміст — клієнтський за id, вузлів немає.
 */
export const previewSettingsMock: MockModule = {
  moduleId: 'host',
  module: { id: 'host', title: 'MaControl', icon: { symbol: 'gearshape.fill', tone: 'gray' }, permissions: [] },
  pages: () => [
    {
      id: SETTINGS_PREVIEW_PAGE_ID,
      module: 'host',
      title: "Прев'ю",
      icon: { symbol: 'eye', tone: 'gray' },
      group: 'system',
      parent: 'settings',
      children: [],
    },
  ],
};
