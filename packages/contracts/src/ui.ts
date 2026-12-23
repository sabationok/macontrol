// Server-driven UI MaControl (скіл `sdui`; MaControl — docs/sdui.md). Модулі в Nest описують сторінку вкладеними вузлами
// (`UiPage` / `UiNode`), але по дроту вона не йде: сервер нормалізує її в таблицю рядків `UiNodeRow` за `id`.
// Клієнти отримують індекс роутів (`UiShell`) і по одній сторінці (`UiPageLayout`), малюють і повертають дії.
// Жодної логіки модулів у рендерерах.

export type UiTone = 'accent' | 'green' | 'orange' | 'red' | 'gray' | 'indigo' | 'yellow';

/** Іконка: назва SF Symbol. Next мапить її на свою іконку, невідому — на крапку. */
export interface UiIcon {
  symbol: string;
  tone: UiTone;
}

/**
 * Де показувати вузол або сторінку: all — і на Mac, і на Vercel/WebApp; local — лише на Mac і в локальному Web UI;
 * mac — лише в SwiftUI Mac-аппки; web — лише у Web UI (локальному й Vercel), поки Mac-аппка не вміє (сервер їй такого не шле).
 */
export type UiScope = 'all' | 'local' | 'mac' | 'web';

/** Дія модуля, яку викликає кнопка. Рендерер шле її як є і нічого не знає про її зміст. */
export interface UiAction {
  module: string;
  name: string;
  params?: Record<string, string | number | boolean>;
}

/**
 * Кнопка: шле `action` (`UiActionButton`), відкриває посилання `href` (`UiLinkButton`), сторінку окремим вікном
 * (`UiWindowButton`) або сторінку застосунку за роутом (`UiOpenButton`), рівно одне з чотирьох.
 */
export type UiButton = UiActionButton | UiLinkButton | UiWindowButton | UiOpenButton;

interface UiButtonBase {
  id: string;
  label: string;
  variant?: 'filled' | 'plain' | 'destructive';
  disabled?: boolean;
}

export interface UiActionButton extends UiButtonBase {
  action: UiAction;
  href?: undefined;
  window?: undefined;
  open?: undefined;
  /** Текст підтвердження перед дією. */
  confirm?: string;
  /**
   * Кнопка старту сесії («Старт», «Продовжити»): клієнт шле разом із дією чернетку сесії модуля дії — вибори рядків
   * з `target: 'session'`, які до цього не йшли на сервер (`UiEvent.value`). Після відправки чернетка порожня.
   */
  draft?: boolean;
  /** Захист власника: спершу Touch ID, лише потім форма / підтвердження (див. `UiActionAuth`). */
  auth?: UiActionAuth;
}

/**
 * Кнопка-посилання: клієнт відкриває `href` (web — нова вкладка, Mac — браузер за замовчуванням) і нічого не шле
 * агентові. Адресу вирішує лише сервер, тільки абсолютна `http:` / `https:` (`isLinkHref`); іншої клієнт не відкриває.
 */
export interface UiLinkButton extends UiButtonBase {
  href: string;
  action?: undefined;
  window?: undefined;
  open?: undefined;
}

/**
 * Кнопка вікна: клієнт відкриває окреме вікно `window.id` з навігацією по сторінках індексу, що мають цей `window`,
 * і нічого не шле агентові. Лише Mac; web такої кнопки не отримує (сторінки вікон мають scope `mac`).
 */
export interface UiWindowButton extends UiButtonBase {
  window: { id: string; title: string };
  action?: undefined;
  href?: undefined;
  open?: undefined;
}

/**
 * Кнопка переходу: клієнт відкриває сторінку застосунку за роутом `open` (той самий зміст, що в `UiItems.open`) і
 * нічого не шле агентові. Малюється звичайною кнопкою.
 */
export interface UiOpenButton extends UiButtonBase {
  open: string;
  action?: undefined;
  href?: undefined;
  window?: undefined;
}

/** Адреса, яку можна віддати в `UiLinkButton.href`: лише абсолютна `http(s)://хост…` без пробілів. */
export function isLinkHref(href: string): boolean {
  return /^https?:\/\/[^\s/?#]+[^\s]*$/i.test(href);
}

export interface UiOption {
  value: string;
  label: string;
  /** Опцію видно, але вибрати не можна (напр. транспорт, вимкнений у своєму модулі). */
  disabled?: boolean;
  /** Пояснення під вибором, коли саме ця опція вибрана («Пароль від 12 символів…»). Шле сервер. */
  note?: string;
}

/** Значення в умові: лише прості типи, порівняння строге за типом. */
export type UiConditionValue = string | number | boolean | null;

/** Умова над станом або чернеткою клієнта. Один обчислювач: `condition.ts`. */
export interface UiCondition {
  /** Шлях через крапку в області. */
  path: string;
  /** За замовчуванням 'state'; 'draft' — спершу чернетка сесії клієнта, потім state. */
  scope?: 'state' | 'draft';
  op: 'eq' | 'neq' | 'in' | 'nin' | 'truthy' | 'falsy';
  value?: UiConditionValue | UiConditionValue[];
}

interface UiNodeBase {
  id: string;
  /** Будь-яка умова істинна — вузол вимкнено. */
  disableIf?: UiCondition[];
  /** Усі умови істинні — вузол видно. */
  visibleIf?: UiCondition[];
  scope?: UiScope;
  /**
   * Стан вузла з AppState (contracts/src/state.ts). Є — клієнт бере стан звідси, а не зі значень вузла; немає —
   * рендерить значення з вузла, як раніше. Обидва шляхи живуть разом до кінця переходу.
   */
  bind?: import('./state').UiNodeBind;
  /**
   * Коли вузол видно, за значенням у AppState (сесія йде / ні). Лише для режимів, не для «недоступно»: недоступне
   * видно сірим через `bind`. Клієнт без стейту або без шляху — показує. Секцію, всі діти якої сховані, не малюють.
   */
  show?: import('./state').UiShow;
  /**
   * Варіанти й дії з довідників AppState (`dicts`), а не з розмітки: селект знає ID довідника варіантів, меню — ID
   * довідника дій і шлях до списку доступних зараз ID. Сторінка від цих даних не залежить. Значення в розмітці —
   * запасні для клієнта, що довідників ще не знає.
   */
  dict?: import('./state').UiDictRef;
  /**
   * Дані вузла за запитом, не зі стейту: джерело і параметри; клієнт сам просить значення, коли сторінка відкрита
   * (`GET /api/ui/data/:source`, `data.get`), і перезапитує на `data.stale`. Див. `data.ts`.
   */
  data?: import('./data').UiDataSpec;
}

/** Група рядків з заголовком і підписом, як у «Системних параметрах». */
export interface UiSection extends UiNodeBase {
  type: 'section';
  title?: string;
  footer?: string;
  /** Стан блоку праворуч від заголовка («● Підключено»). */
  status?: UiStatusBadge;
  /** Дії блоку в шапці («Створити»): 1 — кнопка, 2+ — меню «⋯». */
  actions?: UiMenuItem[];
  /**
   * Що це за секція за змістом, не як її малювати: `summary` — підсумок статистики, рядки «назва — число».
   * Вигляд вирішує клієнт своїми компонентами (Web UI — сітка плиток); клієнт, що не знає `kind`, малює рядки.
   */
  kind?: 'summary';
  /**
   * Фільтр контексту для вузлів даних усередині (`period: 'today'`…): вузол `data` бере фільтри всіх предків від
   * верхнього до найближчого. Вибір у ньому — стан вигляду клієнта; тут лише стартове значення.
   */
  filter?: import('./data').UiDataQuery;
  /**
   * Акордеон: шапка з `title` і стрілкою, вміст згортається. `expanded` — з чого почати; далі розгорнуто чи ні —
   * стан рендерера, серверу не потрібен.
   */
  collapsible?: { expanded?: boolean };
  /**
   * Модалка: на сторінці лишається один рядок (назва `title`, підказка під нею, праворуч кнопка `open`), вміст відкривається глобальним діалогом над
   * усім вікном (не в рамці картки). `locked` діє і там. Разом із `collapsible` не ставиться: модалка важливіша.
   */
  modal?: { open: string };
  /**
   * Мітка в шапці модалки (`modal`) поруч із назвою: стан, від якого залежить вміст («Від акумулятора»). Зазвичай зі
   * стейту через `bind`; клієнт її не рахує.
   */
  badge?: UiStatusBadge;
  /**
   * Коли вміст секції видно, але змінити не можна (сірий, контроли вимкнені), за значенням у AppState — як `show`.
   * `hint` — чому і що зробити («Постав сесію на паузу, щоб змінити»); рендерер показує його під шапкою.
   */
  locked?: { when: import('./state').UiShow; hint: string };
  children: UiNode[];
}

/** Порівняння значення рядка з минулим періодом (того ж розміру). */
export interface UiCompare {
  /** Значення минулого періоду, вже відформатоване, як `value`. */
  previous: string;
  /** Зміна у відсотках від минулого (`+12`, `-40`); null, коли минуле 0. */
  deltaPct: number | null;
  /** Який напрям добрий: `up` — більше краще, `down` — менше (помилки). Без нього зміна нейтральна. */
  goodWhen?: 'up' | 'down';
}

/** Яке налаштування пише контрол рядка; `target` — як у `UiSettingChange.target`. */
export interface UiSettingTarget {
  module: string;
  key: string;
  target?: 'session';
  /** Варіант за джерелом живлення: `ac` / `battery` або `current` (з `mac.power.source`, невідоме — ac). */
  power?: import('./modules').SettingPowerRef;
}

/**
 * Керувальний елемент праворуч у рядку. Перемикач або вибір пишуть налаштування (`setting`),
 * а перемикач без налаштування викликає дії `on` / `off` (напр. старт і стоп сесії).
 */
export type UiControl =
  | {
      type: 'switch';
      /** З `setting` значення в layout немає: клієнт читає його зі стейту там, куди пише (`settingStatePath`). */
      value?: boolean;
      disabled?: boolean;
      /** mac — перемикач лише в аппці на Mac; в інших клієнтах він видно, але вимкнений з `hint` (як пункт меню зі scope mac). */
      scope?: UiScope;
      hint?: string;
      setting?: UiSettingTarget;
      on?: UiAction;
      off?: UiAction;
    }
  | {
      type: 'select';
      /** Як у перемикача: значення налаштування приходить зі стейту. */
      value?: string;
      options: UiOption[];
      custom?: UiSelectCustom;
      disabled?: boolean;
      /** Вибір пише налаштування модуля… */
      setting?: UiSettingTarget;
      /** …або викликає дію з `params.value` = вибране значення (напр. таймер сну). */
      action?: UiAction;
      /** Як показати варіанти: `menu` — системне меню поверх поля (Mac: як `NSPopUpButton`); без поля — список Umbra. */
      presentation?: 'menu';
    }
  /**
   * Кілька кнопок-чипів в одному рядку (`+15 хв`, `+30 хв`…): підпис, іконку, `show` і вимкнений стан рядок тримає
   * один раз. Кожен варіант викликає свою дію.
   */
  | { type: 'choice'; options: { id: string; label: string; action: UiAction }[]; disabled?: boolean; hint?: string }
  /** Повзунок: відпущений, викликає дію з `params.value` = число (гучність, яскравість). */
  | { type: 'slider'; value: number; min: number; max: number; step?: number; disabled?: boolean; action: UiAction }
  | { type: 'button'; button: UiButton };

/** Рядок «назва — значення» або «назва — керувальний елемент», як у SwiftUI-аппці. */
export interface UiRow extends UiNodeBase {
  type: 'row';
  label: string;
  value?: string;
  hint?: string;
  icon?: UiIcon;
  /** Головний рядок модуля: більша іконка, назва жирним, hint як опис у кілька рядків. */
  prominent?: boolean;
  /** Крапка стану перед hint. */
  dot?: { tone: UiTone; pulse?: boolean };
  /** ISO-час: рендерер дописує до hint зворотний відлік H:MM:SS і оновлює його щосекунди. */
  countdownTo?: string | null;
  /** Елемент праворуч замість value. */
  control?: UiControl;
  /** Де показати очікування після кліку по контролу (default `control`). */
  pending?: UiPendingView;
  /** Порівняння з минулим періодом; опційне. */
  compare?: UiCompare;
  /**
   * Одиниця значення («МБ», «год»). Плитка підсумку ставить її дрібно поруч із назвою зверху, а `value` — саме число
   * внизу. Рядок без плитки малює `value` і одиницю разом.
   */
  unit?: string;
}

/**
 * Де клієнт показує очікування після кліку, поки не прийде відповідь (owner, 2026-12-09): значення не міняється
 * наперед, контрол вимкнений. `control` — лоадер у самому контролі; `row` — на всьому рядку чи картці; `toast` —
 * тост-лоадер.
 */
export type UiPendingView = 'control' | 'row' | 'toast';

/** Головний рядок стану: крапка, підпис, великий текст або зворотний відлік. */
export interface UiStatus extends UiNodeBase {
  type: 'status';
  label: string;
  hint?: string;
  icon?: UiIcon;
  tone: UiTone;
  pulse?: boolean;
  value?: string;
  /** ISO-час: рендерер сам рахує зворотний відлік до нього щосекунди. */
  countdownTo?: string | null;
}

/** Перемикач налаштування модуля. Зміна йде як UiSettingChange з цим key. */
export interface UiSwitch extends UiNodeBase {
  type: 'switch';
  label: string;
  hint?: string;
  icon?: UiIcon;
  module: string;
  key: string;
  /** Значення налаштування не в layout (owner, 2026-12-05): клієнт читає його зі стейту за `module` / `key` / `target`. */
  value?: boolean;
  disabled?: boolean;
  /** Перевизначення для сесії, не значення за замовчуванням: рендерер кладе його в `UiSettingChange.target`. */
  target?: 'session';
  /** Варіант за джерелом живлення (`ac` / `battery`) для налаштування з `power: 'both'`; клієнт кладе його в `UiSettingChange.power`. */
  power?: import('./modules').PowerVariant;
}

/** Власне значення у списку: що питати (`variant`) і підписи пункту та форми. */
export interface UiSelectCustom {
  label: string;
  title: string;
  field: string;
  variant: UiSelectCustomVariant;
}

/**
 * `number` — ціле число в полі форми. `duration` — тривалість у хвилинах, яку клієнт набирає барабаном
 * годин і хвилин у модалці.
 */
export type UiSelectCustomVariant =
  | { kind: 'number'; min: number; max: number; unit: string }
  | { kind: 'duration'; min: number; max: number; step: number };

/** Випадний список налаштування модуля. */
export interface UiSelect extends UiNodeBase {
  type: 'select';
  label: string;
  hint?: string;
  icon?: UiIcon;
  module: string;
  key: string;
  /** Як у `UiSwitch.value`. */
  value?: string;
  options: UiOption[];
  custom?: UiSelectCustom;
  disabled?: boolean;
  /** Як у `UiSwitch.target`. */
  target?: 'session';
  /** Як у `UiSwitch.power`. */
  power?: import('./modules').PowerVariant;
}

/** Ряд кнопок однакової ширини. */
export interface UiButtons extends UiNodeBase {
  type: 'buttons';
  buttons: UiButton[];
}

/** Список записів (історія, журнал). */
export interface UiList extends UiNodeBase {
  type: 'list';
  /**
   * `tone` — кольорова крапка перед назвою; `share` (0…1) — заливка рядка зліва направо цим кольором; `chip` — коротка
   * мітка біля назви; `open` — id сторінки, яку відкриває рядок (з ›).
   */
  items: { id: string; label: string; hint?: string; value?: string; tone?: UiTone; share?: number; chip?: string; open?: string; data?: Record<string, string | number> }[];
  empty?: string;
  /** Порядок на вибір користувача, як в `items`; `by` — шлях від рядка (`label`, `data.total`). */
  sorting?: UiSorting;
}

export interface UiText extends UiNodeBase {
  type: 'text';
  text: string;
  tone?: UiTone;
}

/**
 * Вкладки всередині секції: перемикач зверху і вміст вибраної вкладки під ним.
 * Вибір вкладки — стан рендерера, агентові він не потрібен.
 */
export interface UiTabs extends UiNodeBase {
  type: 'tabs';
  /** `bind` — пропи вкладки зі стейту, як у вузла. Назва вкладки ніколи не несе статусу (owner, 2026-12-10). */
  tabs: { id: string; label: string; bind?: import('./state').UiPropsBind; children: UiNode[] }[];
  /** Вкладка, з якої почати. */
  value?: string;
  /** Вкладка з крапкою: та, що важлива зараз (поточне джерело живлення), зі стейту через `bind`. Назва — без змін. */
  marked?: string;
  /** Вибір вкладки пише це налаштування (id вкладки), коли від нього залежить дія модуля. */
  setting?: { module: string; key: string };
  /** Плашка вкладок прилипає до верху скрол-області. */
  sticky?: boolean;
  /**
   * Ця плашка пише вибрану вкладку в `location.hash` сторінки (`/app/debug/pages#tree`) і читає її при завантаженні.
   * Хеш належить одній плашці на сторінку: першій `tabs` або тій, що має `hash: true`.
   */
  hash?: boolean;
  /** Підпис плашки рівня сторінки: з ним вона малюється рядком фільтра (підпис зліва, вкладки справа); без нього — перемикач по центру. */
  label?: string;
}

/** Великий таймер на всю ширину: зворотний відлік до `until` або `value`, коли відліку немає. */
export interface UiTimer extends UiNodeBase {
  type: 'timer';
  /** ISO-час: рендерер рахує H:MM:SS щосекунди. */
  until?: string | null;
  /** ISO-час початку: з ним колір відліку йде від зеленого до червоного за часткою часу, що лишилась. */
  from?: string | null;
  /** Текст замість відліку (запланована тривалість, «—»). */
  value: string;
  /** Підпис під таймером. */
  caption?: string;
  /**
   * Підпис, коли є `until`: «<untilCaption> HH:MM» (час кінця за годинником клієнта) замість `caption`. Так `until`
   * може прийти зі стейту, а layout лишається той самий.
   */
  untilCaption?: string;
  /**
   * Сесія на паузі: `until` — null, рендерер показує цей залишок (секунди) застиглим замість `value`. Береться зі
   * стейту (`sessions.<module>.remainingSeconds`).
   */
  remainingSeconds?: number | null;
  /**
   * Без `until` і без паузи: що запустить «Старт» (зі стейту, `<module>.view.plan`). Рендерер сам показує тривалість
   * (H:MM:00) і під нею «<planCaption> HH:MM» за своїм годинником, оновлюючи щохвилини, замість `value` / `caption`.
   */
  plan?: import('./state').SessionPlan | null;
  /** Підпис перед часом кінця плану: «Старт — до» → «Старт — до 18:40». */
  planCaption?: string;
  tone?: UiTone;
  /**
   * Звідки таймер бере числа (owner, 2026-12-10): один вузол замість кількох, перемкнутих `show`. Клієнт бере перше
   * джерело, чия умова `when` збігається зі стейтом (та сама форма й той самий `isShown`, що в `show`), і малює лише
   * його; поля вище тоді не діють, крім `value` як запасного тексту. Без `sources` — старий шлях (`until`, `plan`…).
   */
  sources?: UiTimerSource[];
}

/** Одне джерело таймера: умова і звідки числа (`variant.kind`). Лише дані: шляхи стейту, підписи, тон. */
export interface UiTimerSource {
  /** Як `show`; без умови — джерело діє завжди (ставиться останнім). */
  when?: import('./state').UiShow;
  tone?: UiTone;
  variant: UiTimerSourceVariant;
}

export type UiTimerSourceVariant =
  /** Сесія йде: відлік до `until`, колір від зеленого до червоного з `from`; під ним «<caption> HH:MM». Без `until` (безстрокова) — `value`. */
  | { kind: 'countdown'; until: string; from?: string; caption?: string; value: string }
  /** Пауза: застиглий залишок (секунди) зі стейту. */
  | { kind: 'paused'; remaining: string; caption?: string }
  /**
   * Без сесії: що запустить «Старт». `plan` — шлях до `SessionPlan` сервера. Поки вибір тривалості ще в чернетці форми
   * старту (`draft` — той самий `UiSettingTarget`, що в рядка «Тривалість»), і план — тривалість, клієнт бере
   * секунди вибраного варіанта з `seconds` (значення опції → секунди), без запиту. Під ним «<caption> HH:MM» за
   * годинником клієнта.
   */
  | { kind: 'plan'; plan: string; caption: string; draft?: UiSettingTarget; seconds?: Record<string, number> }
  /** Стале значення («—» поки Mac офлайн) з підписом. */
  | { kind: 'fixed'; value: string; caption?: string };

/** Стовпчик (або сегмент stacked-стовпчика) графіка: початок бакета і значення. */
export interface UiChartPoint {
  /** ISO-час початку бакета. */
  start: string;
  value: number;
  /** Серія stacked-графіка; точки з тим самим start складаються в один стовпчик. */
  series?: string;
  /** Позначка на стовпчику (стрибок): червона крапка над ним. */
  mark?: boolean;
}

/**
 * Метрика: назва і вже відформатоване значення, клітинка в сітці метрик (під графіком за період; на картці `item`
 * замість значків). `tone` — колір значення лише там, де є стан (велика, росте); без нього — звичайний текст.
 */
export interface UiMetric {
  label: string;
  value: string;
  tone?: UiTone;
}

/** Інсайт графіка: подія за його період (стрибок), рядок під метриками. */
export interface UiChartInsight {
  id: string;
  title: string;
  text?: string;
  tone?: UiTone;
}

/** Що змінюється з періодом графіка: точки, середнє, метрики, інсайти. */
export interface UiChartView {
  unit: UiChart['unit'];
  points: UiChartPoint[];
  /** Пунктир середнього з підписом («середнє»). */
  average?: { value: number; label: string };
  metrics?: UiMetric[];
  insights?: UiChartInsight[];
  /** Текст, коли за період немає жодної точки. */
  empty?: string;
}

/** Період графіка: сегмент над ним; вибраний — стан графіка на клієнті, дані всіх періодів уже прийшли. */
export interface UiChartPeriod extends UiChartView {
  id: string;
  label: string;
}

/** Стовпчиковий графік по часу: Mac-аппка — як «Акумулятор» у Системних параметрах, веб — простіші стовпчики. */
export interface UiChart extends UiNodeBase {
  type: 'chart';
  title: string;
  /** Розмір бакета: від нього підписи осі X. */
  unit: 'minute' | 'hour' | 'day' | 'week' | 'month';
  points: UiChartPoint[];
  /** Колір однієї серії. */
  tone?: UiTone;
  /** Колір кожної серії stacked-графіка. */
  tones?: Record<string, UiTone>;
  /** Як підписати шкалу: кількість, тривалість (секунди), байти, відсотки чи дробове число. */
  format?: 'count' | 'duration' | 'bytes' | 'percent' | 'number';
  /** Пунктирна лінія ліміту. */
  limit?: number;
  /** Пунктир середнього з підписом. */
  average?: UiChartView['average'];
  /**
   * Двосторонній графік: серії з `below` малюються вниз від нульової лінії посередині, решта — вгору.
   * У кожної половини своя шкала (максимум її боку), підписи осі — абсолютні значення. `average` і `limit` — для верхньої.
   */
  mirror?: { below: string[] };
  /** Метрики графіка за період: рядок клітинок під ним (не плитки сторінки). */
  metrics?: UiMetric[];
  /** Інсайти графіка за період: рядки під метриками. */
  insights?: UiChartInsight[];
  /** Періоди: сегмент над графіком; вибраний період замінює `unit`, `points`, `average`, `metrics`, `insights`. */
  periods?: UiChartPeriod[];
  /** З якого періоду почати; без нього — перший. */
  period?: string;
  /**
   * Показники одного графіка (памʼять, процесор): сегмент над ним; вибраний замінює `format`, `tone` і `periods`.
   * Графік лишається на місці, міняються дані, тож стовпчики й числа плавно переходять до нових значень (owner,
   * 2026-12-23). Дотик до стовпчика показує в підказці й значення інших показників за той самий проміжок.
   */
  measures?: UiChartMeasure[];
  /** З якого показника почати; без нього — перший. */
  measure?: string;
}

/** Показник графіка: свої формат, колір і періоди над тими самими проміжками часу, що й в інших показників. */
export interface UiChartMeasure {
  id: string;
  label: string;
  format?: UiChart['format'];
  tone?: UiTone;
  periods: UiChartPeriod[];
}

/**
 * Колір дії: default — сіра, accent — синя, warn — помаранчева, danger — червона.
 * Нове замість `UiButton.variant`; старі кнопки лишаються, поки сервер і Swift не перейдуть.
 */
export type UiActionVariant = 'default' | 'accent' | 'warn' | 'danger';

/**
 * Захист дії власником. `touchId`: клієнт спершу шле `params.step = 'prove'` тією самою дією; сервер питає Touch ID
 * і віддає підтвердження (`<module>.live.proof`). Лише після нього клієнт відкриває форму чи підтвердження, а
 * submit несе `params.proof`. Сервер перевіряє підтвердження сам (декоратор `@BotAction(…, { touchId })`).
 */
export type UiActionAuth = 'touchId';

/** Підтвердження перед дією: діалог з заголовком, текстом і кнопкою OK (ліворуч завжди «Скасувати»). */
export interface UiConfirm {
  title: string;
  text: string;
  ok: string;
}

/** Поле форми дії. Значення йде в `action.params[name]`. */
export interface UiFormField {
  name: string;
  label: string;
  kind: 'text' | 'password' | 'url' | 'select' | 'time' | 'number' | 'duration' | 'action';
  value?: string;
  /** Підпис кнопки підтвердження для `time` (сервер, не клієнт): «Обрати». */
  confirmLabel?: string;
  /** Шлях у AppState, звідки взяти `value` (поточна назва): форма не несе даних, сторінка від них не залежить. */
  bind?: string;
  placeholder?: string;
  /** Лише для `number`: межі, крок і одиниця праворуч від поля («МБ», «%»). Значення все одно йде рядком. */
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  hint?: string;
  required?: boolean;
  minLength?: number;
  /** Ім'я іншого поля, з яким значення має збігтися («Повторіть пароль»). Клієнт показує незбіг одразу, сервер перевіряє ще раз. */
  sameAs?: string;
  /** Лише для `select`. */
  options?: UiOption[];
  /** Заголовок секції форми: поля з однаковим `section` ідуть підряд під одним заголовком. */
  section?: string;
  /** Поле видно лише тоді, коли `show` за контекстом виклику (`ctx.<поле>` = `action.params`) це дозволяє. Інакше приховане. */
  show?: import('./state').UiShow;
  /** Пояснення поля: клієнт показує його лише підказкою біля назви (не рядком під полем); для `select` так само `options[].note`. Лише коли поле без нього незрозуміле. */
  note?: string;
  /** `duration`: значення в хвилинах рядком; одиниці вибору, межі (хв) і значення «вимкнено» (`off`: значення '0'). */
  duration?: UiDurationSpec;
  /** Текст помилки, коли значення `duration` поза межами `duration.minMinutes` / `maxMinutes` («до 90 днів»). Стоячою приміткою не показується. */
  limitLabel?: string;
  /** `action`: рядок форми з кнопкою (`action.label`), яка шле свою дію одразу, без значення поля; `confirm` — діалог перед нею. */
  action?: UiMenuItem;
}

/** Поле тривалості: одиниці, межі в хвилинах, підпис «вимкнено» (значення '0'). */
export interface UiDurationSpec {
  units: ('min' | 'hour' | 'day')[];
  minMinutes: number;
  maxMinutes: number;
  off?: string;
}

/**
 * Форма дії: одне поле — інлайн (рядок стає полем з «Скасувати» / OK), два і більше — модалка.
 * Вибір між ними робить рендерер за кількістю полів, сервер його не задає.
 */
export interface UiForm {
  title?: string;
  fields: UiFormField[];
  /** Підпис кнопки OK; без нього «Зберегти». */
  submit?: string;
  /** Під заголовком дрібно (адреса точки входу). */
  subtitle?: string;
  /** Шлях у AppState, звідки взяти `subtitle` (адреса живе в стейті, не в розмітці). */
  subtitleBind?: string;
  /** Синій значок біля заголовка («нове»). */
  badge?: string;
}

/**
 * Пункт дії. Сервер віддає вже розв'язаний список за станом (видано → лише «Відкликати», ні → лише «Запит»);
 * клієнт нічого не перевіряє. 1 пункт — кнопка, 2+ — меню «⋯», 0 — нічого.
 */
export interface UiMenuItem {
  id: string;
  label: string;
  icon?: UiIcon;
  variant: UiActionVariant;
  action: UiAction;
  confirm?: UiConfirm;
  /** Дія з формою: клієнт збирає поля і шле `action` з їхніми значеннями в params. */
  form?: UiForm;
  /** Захист власника: Touch ID перед формою. */
  auth?: UiActionAuth;
  /** mac — у web пункт видно, але він вимкнений з `hint`. */
  scope?: UiScope;
  hint?: string;
  disabled?: boolean;
}

/** Мітка-чип без дії (напр. «Tailscale»). */
export interface UiTag {
  label: string;
  tone?: UiTone;
}

/** Стан словом з крапкою: «● Активна», «● Підключено». */
export interface UiStatusBadge {
  label: string;
  tone: UiTone;
  pulse?: boolean;
}

/**
 * Картка елемента (пристрій, група, дозвіл, мережа, сесія). Зверху вниз: заголовок (назва; праворуч статус,
 * керування, дії), теги, значення для копіювання, коментар. Під заголовком і в коментарі кнопок немає.
 */
export interface UiItem extends Omit<UiNodeBase, 'data'> {
  type: 'item';
  title: string;
  icon?: UiIcon;
  /** Один дрібний сірий рядок під заголовком, обрізаний посередині «…»; повний текст — у підказці. Напр. шлях програми. */
  subtitle?: string;
  status?: UiStatusBadge;
  /**
   * Компактні значки праворуч у тому ж рядку, поруч і в порядку масиву, після `status` (напр. памʼять і процесор
   * програми). Відсутнє значення не малюється: сервер просто не кладе значок, прочерків немає. Другого рядка тегів не треба.
   */
  badges?: UiStatusBadge[];
  /**
   * Метрики картки сіткою клітинок під заголовком, як під графіком (памʼять, процесор, процеси програми). Клієнт, що
   * малює `metrics`, не малює `badges`.
   * TODO(cleanup): сервер шле поруч і старі `badges`, поки Mac-аппка не малює `metrics`; потім `badges` прибрати.
   */
  metrics?: UiMetric[];
  tags?: UiTag[];
  /** Значення лише для читання (адреса, ID) під заголовком з кнопкою «Копіювати». */
  copy?: { value: string; label?: string };
  comment?: string;
  /** Смуга заповнення під рядком. */
  meter?: UiItemMeter;
  /** Керування праворуч у заголовку (напр. перемикач «публікувати» топіка). */
  control?: UiControl;
  actions?: UiMenuItem[];
  /** Де показати очікування після кліку по контролу чи дії (default `control`). */
  pending?: UiPendingView;
  /**
   * Сирі значення запису для сортування, груп і пошуку списку `items`; не малюються.
   * TODO(cleanup): назва збігається з `UiNodeBase.data` (джерело даних); перейменувати (`fields`) разом із клієнтами.
   */
  data?: Record<string, string | number | boolean | null>;
  /** Натиск на картку відкриває цю сторінку (детальну, `UiPage.detail`); праворуч шеврон. */
  open?: string;
  /** Іконки-посилання в заголовку, праворуч від статусу (нова вкладка, без дії на сервері); `tools` приходить зі стейту. */
  tools?: UiItemTool[];
  /**
   * Шестірня в заголовку після `tools`: пункт дії з формою (`form`, `auth`), контекст виклику в `action.params`. Розмітка
   * стала: значення полів форми беруться зі стейту через `form.fields[].bind` (`resolveNodeProps`), не з розмітки.
   */
  gear?: UiMenuItem;
}

/**
 * Смуга заповнення: «використано стільки з ліміту». З `warnAt` / `alertAt` (частка 0..1) рендерер
 * сам переходить у жовтий / червоний. `label` — текст над смугою («1,2 з 5 ГБ»), сервер форматує його сам.
 */
export interface UiItemMeter {
  value: number;
  max: number;
  label?: string;
  warnAt?: number;
  alertAt?: number;
}

/** Іконка-посилання рядка: відкриває адресу в новій вкладці (`isLinkHref`), дії на сервері немає. Адреса — зі стейту (`bind`). */
export interface UiItemTool {
  id: string;
  label: string;
  icon: UiIcon;
  href: string;
}

/** Запис списку `items`: картка `item`, уже готова до показу, без `type` і посилань на стейт. */
export type UiItemEntry = Omit<UiItem, 'type' | 'scope' | 'bind' | 'show' | 'dict'>;

/**
 * Картки з даних, яких наперед не знати скільки (запити, пристрої, правила): записи — масив у стейті через
 * `bind: { props: { items: '<модуль>.view.<список>' } }`, у розмітці лише сам вузол і `empty`. Кожен запис має `id`.
 * Сервер шле зміну одного запису операцією за `id` (`item.set` / `item.add` / `item.remove`), не весь масив. Клієнт
 * пише свіжі поля в індекс `id → поля` поруч зі списком і малює `{ ...запис, ...індекс[id] }`; новий масив цілком
 * скидає індекс. Сортування, групи й пошук рахуються від злитих записів (owner, 2026-12-09).
 */
export interface UiItems extends UiNodeBase {
  type: 'items';
  /** Запасне значення з розмітки (зазвичай порожнє): справжні записи приходять зі стейту. */
  items: UiItemEntry[];
  /** Текст, коли записів немає. */
  empty?: string;
  /**
   * Список ще не прийшов або сервер його не дав (за шляхом `bind.props.items` у стейті нічого або null): текст з іконкою замість
   * порожнього місця і, за бажання, кнопка `reload` («Перезавантажити»), що просить сервер зібрати дані знову.
   */
  missing?: { text: string; reload?: UiActionButton };
  /** Порядок: шлях від запису (`title`, `data.lastSeen`). Без нього — як прийшло. */
  sort?: UiItemsSort;
  /** Групи: шлях від запису; над списком сегменти (до 5) чи дропдаун. Вибрана група — стан списку на клієнті. */
  groupBy?: UiItemsGroupBy;
  /** Пошук: поле над списком, шукає підрядок у цих полях запису. */
  search?: UiItemsSearch;
  /**
   * Порядок на вибір користувача: дропдаун полів із напрямком над списком. Вибране — стан списку на клієнті.
   * Поруч із `sort` не ставиться.
   */
  sorting?: UiSorting;
  /**
   * Скільки перших записів показати після порядку й пошуку. Сервер шле весь набір, а клієнт ріже його вже за вибраним
   * порядком: «топ за процесором» — справжні лідери за процесором, а не переставлений топ за памʼяттю.
   */
  limit?: number;
}

/** Поле, за яким список можна сортувати; `order` — перший напрямок. */
export interface UiSortField {
  by: string;
  label: string;
  order?: 'asc' | 'desc';
}

/** Сортування на вибір: поля, початковий порядок (немає — перше поле) і чи можна кілька рівнів. */
export interface UiSorting {
  fields: UiSortField[];
  initial?: UiItemsSort[];
  multi?: boolean;
}

export interface UiItemsSort {
  by: string;
  order?: 'asc' | 'desc';
}

export interface UiItemsGroupBy {
  by: string;
  /** Підпис групи за значенням поля; немає — саме значення. */
  labels?: Record<string, string>;
  /** Перша група «Усі» (усі записи); без неї — перша група за порядком. */
  all?: string;
  /** Групи в цьому порядку навіть порожні (вкладка з нулем); без нього — лише ті, що є в записах. */
  values?: string[];
  /** Кількість записів у підписі групи («Proxy · 2»). */
  counts?: boolean;
  /** Другий рівень вкладок у вибраній групі; ряд є, лише коли в ній більше однієї підгрупи. */
  then?: UiItemsGroupBy;
  /**
   * Перемикач вигляду: групи вкладками або весь список без груп. Підписи — від сервера; вибір — стан клієнта, він
   * його памʼятає. Обидва вигляди з тих самих записів.
   */
  views?: {
    tabs: string;
    list: string;
    /**
     * Шлях від запису до підпису, що в «Списку» стає сірим тегом картки («Proxy › Vercel»): у «Вкладках» його каже
     * сама вкладка, тож картка його не повторює.
     */
    tag?: string;
  };
}

export interface UiItemsSearch {
  by: string[];
  placeholder?: string;
}

/** Шматок кола: частка цілого зараз. */
export interface UiDonutSlice {
  id: string;
  label: string;
  value: number;
  /** Значення словом у легенді («5,3 ГБ»). */
  valueLabel: string;
  /** Без кольору — сірий (решта, «Інші»). */
  tone?: UiTone;
  /** Рядок легенди відкриває цю сторінку. */
  open?: string;
  /** Підпис після назви дрібно («· 9»). */
  hint?: string;
}

/** Кругова діаграма з легендою під нею. Сума `slices` — частина `total`; решта кола порожня («Вільно»). */
export interface UiDonut extends UiNodeBase {
  type: 'donut';
  slices: UiDonutSlice[];
  /** Ціле; без нього — сума шматків. */
  total?: number;
  /** Великий підпис у центрі й маленький під ним. */
  center?: string;
  caption?: string;
  /** Підпис порожньої частини в легенді («Вільно»), коли є `total`. */
  restLabel?: string;
  restValueLabel?: string;
}

/**
 * Сповіщення в сторінці: info / warn / error. Стоїть першим на сторінці, над картками, не серед рядків налаштувань.
 * Layout з усіма сповіщеннями сервер збирає раз, клієнт його кешує; коли сповіщення видно, клієнт вирішує сам зі
 * стейту: `show` (умова над AppState, як у будь-якого вузла) і `once` (закрите раз — `notices.dismissed.<once>`).
 * Сервер не додає і не прибирає вузли сповіщень під час роботи.
 */
export interface UiNotice extends UiNodeBase {
  type: 'notice';
  variant: 'info' | 'warn' | 'error';
  icon?: UiIcon;
  title?: string;
  text: string;
  /** Прилипає до краю скрол-області; без поля — у потоці. */
  sticky?: 'top' | 'bottom';
  /**
   * Є — хрестик; клік шле цю дію, а клієнт ховає сповіщення одразу (pending) і далі слідує стейту; дія не вдалась —
   * сповіщення вертається. Для одноразового — `noticeDismissAction(once)`.
   */
  dismiss?: UiAction;
  /**
   * Одноразове сповіщення: його ID з версією (`proximity.bluetooth@1`). Закрите (`notices.dismiss`) сервер пам'ятає в
   * SQLite і кладе в стейт `notices.dismissed.<once>` = true; клієнт тоді не малює вузол, на будь-якому пристрої.
   * Новий текст, який треба показати знову, — нова версія ID.
   */
  once?: string;
}

/**
 * Пояснення перед дією (діалог у Web UI, наприклад перед переходом за посиланням). `id` — ключ відмови: клієнт пише
 * «Більше не показувати» в свій instance state як `notice.<id>`, сервер його не знає. `policy` — коли показувати
 * (обирає власник пояснення): `always` щоразу, `untilDismissed` доки не відмовлено, `once` один раз, `remindAfter`
 * знову через `remindAfterMs` після відмови (лише для нього).
 */
export interface UiActionNotice {
  id: string;
  title: string;
  text: string;
  policy: 'always' | 'untilDismissed' | 'once' | 'remindAfter';
  /** Лише для `remindAfter`: скільки мс ховати пояснення після відмови. */
  remindAfterMs?: number;
  /** Галочка «Більше не показувати»; має сенс лише з `untilDismissed` або `remindAfter`. Без неї галочки немає. */
  dontAskAgain?: { label: string };
  /** Що користувач копіює: показується окремим рядком з кнопкою копіювання, не в тексті. */
  copy?: { value: string; label?: string };
}

/** Роздільна лінія; з `word` — лінія, слово, лінія («або»). */
/**
 * Поле налаштування модуля в рядку: текст або число. Пише `{ module, key }` після Enter або коли поле втрачає фокус,
 * як `switch` / `select`. Порожнє або поза `min` / `max` — не шле, показує помилку під полем.
 * Поки лише web; Mac пропускає вузол як невідомий.
 */
export interface UiInput extends UiNodeBase {
  type: 'input';
  label: string;
  hint?: string;
  icon?: UiIcon;
  module: string;
  key: string;
  kind: 'text' | 'time' | 'number';
  /** Не шле сервер: клієнт читає значення зі стейту за адресою `module` / `key` (`settingStatePath`). */
  value?: string | number;
  placeholder?: string;
  /** Лише для `number`. */
  min?: number;
  max?: number;
  step?: number;
  /** Одиниця праворуч від поля («МБ», «хв»). */
  unit?: string;
  /** Підпис кнопки підтвердження для `time` (сервер, не клієнт): «Зберегти». */
  confirmLabel?: string;
  disabled?: boolean;
}

/**
 * Смуга заповнення: «використано стільки з ліміту». Колір — `tone`, а з `warnAt` / `alertAt` (частка 0..1) рендерер
 * сам переходить у жовтий / червоний. `valueLabel` — текст праворуч («1,2 з 5 ГБ»), сервер форматує його сам.
 * Поки лише web; Mac пропускає вузол як невідомий.
 */
export interface UiProgress extends UiNodeBase {
  type: 'progress';
  label: string;
  hint?: string;
  icon?: UiIcon;
  value: number;
  max: number;
  valueLabel?: string;
  tone?: UiTone;
  warnAt?: number;
  alertAt?: number;
  /**
   * Рядок — голова акордеона (шеврон на початку), `children` малюються під ним. Розгорнуто чи згорнуто — стан виду
   * рендерера; `expanded` лише початкове значення. На дроті діти — окремі рядки таблиці (діти рядка progress), у
   * пропсах лишається тільки `expanded`.
   */
  expand?: { expanded?: boolean; children: UiNode[] };
}

/** Один варіант в `UiPicker`: що показати, коли його вибрано. */
export interface UiPickerOption {
  value: string;
  label: string;
  /** Пілюля стану варіанта. */
  status?: { label: string; tone: UiTone };
  /** Один рядок про варіант. */
  info?: string;
}

export interface UiPickerGroup {
  value: string;
  label: string;
  options: UiPickerOption[];
}

/**
 * Вибір у два рівні: групи (короткий segmented) і варіанти вибраної групи (select), далі деталь вибраного варіанта
 * (`status`, `info`, шестірня з `actions[<group>.<option>]`) і `hint` під нею. Обидва перемикачі — лише стан перегляду: клієнт нічого не
 * пише на сервер, `selected` — з чого почати. Одна група — без segmented, один варіант — без select, лише деталь.
 * Поки лише web; Mac пропускає вузол як невідомий.
 */
export interface UiPicker extends UiNodeBase {
  type: 'picker';
  label?: string;
  selected: { group: string; option: string };
  groups: UiPickerGroup[];
  hint?: string;
  /**
   * Шестірні варіантів: пункт дії з формою за ключем `<group.value>.<option.value>`. Розмітка стала (будується раз);
   * значення полів форми — зі стейту через `form.fields[].bind`. Варіант без запису шестірні не має.
   */
  actions?: Record<string, UiMenuItem>;
}

export interface UiSeparator extends UiNodeBase {
  type: 'separator';
  word?: string;
}

/**
 * QR-код з рядка (посилання сполучення). Сторінка з ним — лише scope mac. `imageUrl` — готова картинка від сервісу QR
 * (сервер будує адресу, клієнт сервісу не знає); без неї або коли картинка не вантажиться — клієнт малює `value` сам.
 * `value` — сам текст: для копіювання і запасного малювання. `expiresAt` — коли код перестане діяти: рендерер
 * затемнює QR, сервер тоді ж шле новий.
 */
export interface UiQr extends UiNodeBase {
  type: 'qr';
  value: string;
  imageUrl?: string | null;
  expiresAt?: string | null;
}

/** Вид переглядача `json`: `tree` — вкладено, `index` — плоский список за id, `text` — сирий JSON. */
export type UiJsonView = 'tree' | 'index' | 'text';
/** Рівень показу: `loaded` — що клієнт уже тримає, `full` — усе з сервера (клієнт довантажує сторінки). */
export type UiJsonLevel = 'loaded' | 'full';

/**
 * Перегляд JSON (компонент JsonViewer): згорнути / розгорнути, пошук за шляхом, копіювання шляху чи значення, дерево
 * або сирий текст. Значення — `value` (зазвичай з `bind.props.value`) або, з `source`, власна копія клієнта того, що
 * йому надіслав сервер: `state` — AppState, `index` — індекс роутів, `pages` — завантажені сторінки таблицею вузлів,
 * `app` — весь зміст: навігація (індекс) і сторінки з усіма вузлами. Для `app` є два незалежні перемикачі, якими
 * володіє клієнт: вид (`views`) і рівень (`levels`).
 */
export interface UiJson extends UiNodeBase {
  type: 'json';
  value?: unknown;
  source?: 'state' | 'index' | 'pages' | 'app';
  /** Текст, коли значення немає. */
  empty?: string;
  /** Види для перемикача (порядок списку) і той, з якого починати; без поля — «Дерево | Текст». */
  views?: { items: { id: UiJsonView; label: string }[]; start?: UiJsonView };
  /** Рівні показу (`source: 'app'`): підписи, початковий і рядок прогресу (`{done}` з `{total}`). */
  levels?: { items: { id: UiJsonLevel; label: string }[]; start?: UiJsonLevel; progress: string };
}

/** Рядок `masterDetail`: як у `list`, плюс поля для фільтрів (`data`) і значення для панелі деталей (`detail`). */
export interface UiMasterDetailItem {
  id: string;
  label: string;
  hint?: string;
  value?: string;
  tone?: UiTone;
  chip?: string;
  /** Поля рядка, за якими фільтрують (`filters[].key`). */
  data?: Record<string, string>;
  /** Що показати праворуч у JsonViewer, коли рядок вибрано. */
  detail?: unknown;
}

/**
 * Список зліва і деталі вибраного рядка справа (JSON). Фільтри, пауза, очищення й вибраний рядок — стан перегляду
 * клієнта, сервер про них не знає; пауза тримає показаний список, очищення ховає рядки, що вже прийшли. Підписи — від
 * сервера.
 */
export interface UiMasterDetail extends UiNodeBase {
  type: 'masterDetail';
  items: UiMasterDetailItem[];
  /** Фільтри над списком: `key` — поле `data` рядка; порожнє значення варіанта — «усі». */
  filters?: { key: string; label: string; options: { value: string; label: string }[] }[];
  labels: { pause: string; resume: string; clear: string };
  empty?: string;
  /** Текст панелі деталей, поки нічого не вибрано. */
  detailEmpty?: string;
}

/** Список з деталями в тому самому блоці. Вибір належить рендереру. */
export interface UiDrillList extends UiNodeBase {
  type: 'drillList';
  items: UiDrillListItem[];
  /** Джерело, відкрите при першому показі. */
  open?: string;
}

export interface UiDrillListItem {
  id: string;
  title: string;
  subtitle?: string;
  end?: UiStatusBadge;
  children: UiNode[];
}

export type UiNode =
  | UiSection
  | UiRow
  | UiStatus
  | UiSwitch
  | UiSelect
  | UiButtons
  | UiList
  | UiText
  | UiTabs
  | UiTimer
  | UiChart
  | UiItem
  | UiItems
  | UiNotice
  | UiSeparator
  | UiQr
  | UiInput
  | UiProgress
  | UiPicker
  | UiDonut
  | UiJson
  | UiMasterDetail
  | UiDrillList;

/**
 * Сторінка так, як її пише модуль на сервері: вкладені вузли. Лише джерело для нормалізації, по дроту не йде
 * (`normalizePage` в агенті → `UiPageLayout`); клієнти її не бачать.
 */
export interface UiPage {
  id: string;
  module: string;
  title: string;
  icon: UiIcon;
  /**
   * Група в бічному меню: модулі разом, системні сторінки окремо, сторінки Debug — своєю групою після системних
   * (будується як модулі: модуль — перша сторінка, решта — дочірні).
   */
  group: 'modules' | 'system' | 'debug';
  scope?: UiScope;
  /**
   * Вікно, якому належить сторінка (id з `UiWindowButton.window.id`): у бічному меню її немає; навігацію вікна
   * клієнт будує з індексу — сторінки цього вікна в порядку індексу, вкладеність через `parent`.
   */
  window?: string;
  /**
   * Батьківська сторінка: у навігації вікна, а для системної сторінки без вікна — у меню (дочірня стає вкладкою
   * батька, як сторінки модуля). Без неї — корінь.
   */
  parent?: string;
  /**
   * Детальна сторінка (програма в «Памʼяті»): ні в меню, ні у вкладках; відкривається з `UiItem.open`, у крихтах —
   * після `parent`. Потребує `parent`.
   */
  detail?: boolean;
  /** Стан праворуч від назви в навігації вікна («1 своє»). */
  status?: UiStatusBadge;
  /** Видно сірим (напр. канал ще не підключено), але відкрити можна. */
  muted?: boolean;
  /**
   * Шаблон сторінки запису (мережа, програма): імена параметрів роуту по порядку. Адреса — `<id>/<p1>/<p2>`
   * (`pageRoute`), клієнт підставляє значення в `{ключ}` усіх рядків сторінки (`instantiatePage`). Сторінка одна на
   * всі записи і збирається раз; значення запису — у стейті за шляхами з `{ключ}`. Потребує `detail`.
   */
  params?: string[];
  /**
   * Пропи сторінки зі стейту (назва, `status`, `muted`): шлях може мати `{ключ}` параметрів. Індекс збирається раз на
   * старті, тож усе, що залежить від даних, — лише так.
   */
  bind?: import('./state').UiPropsBind;
  /** Фільтр контексту для вузлів даних сторінки (див. `UiSection.filter`). */
  filter?: import('./data').UiDataQuery;
  children: UiNode[];
}

// ── Дріт: індекс роутів і сторінка таблицею вузлів ────────────────────────────────────────────────────────────

/** Корінь сторінки в таблиці: рядок з `id` сторінки, його діти — вузли верхнього рівня. */
export interface UiPageRoot {
  type: 'page';
  /** Фільтр контексту сторінки для вузлів даних (`UiPage.filter`). */
  filter?: import('./data').UiDataQuery;
}

/** Вкладка вузла `tabs` у таблиці: свій рядок, діти — вміст вкладки. `value` — те, що пишуть `tabs.value` / `setting`. */
export interface UiTab {
  type: 'tab';
  value: string;
  label: string;
  bind?: import('./state').UiPropsBind;
}

/** Елемент `drillList` у таблиці. Вміст зберігається в дочірніх рядках. */
export interface UiDrillItemRow extends Omit<UiDrillListItem, 'id' | 'children'> {
  type: 'drillItem';
  value: string;
}

/** Пропси вузла в рядку: без `id` (він у рядку) і без дітей (вони в `children` рядка). */
type UiRowProps<T> =
  T extends UiSection ? Omit<T, 'id' | 'children'> :
  T extends UiTabs ? Omit<T, 'id' | 'tabs'> :
  T extends UiDrillList ? Omit<T, 'id' | 'items'> :
  T extends UiProgress ? Omit<T, 'id' | 'expand'> & { expand?: { expanded?: boolean } } :
  Omit<T, 'id'>;

export type UiNodeProps = UiRowProps<UiNode> | UiTab | UiDrillItemRow | UiPageRoot;

/** Пропси вузла типу `type`. */
export type UiNodePropsOf<K extends UiNodeProps['type']> = Extract<UiNodeProps, { type: K }>;

/** Рядок таблиці сторінки (скіл `sdui` «Page layout as a node table»). */
export interface UiNodeRow {
  /** Стабільний між збираннями: `<сторінка>.<вузол>`, ставить сервер; не позиція в масиві. */
  id: string;
  /** null лише в кореня. Похідне: ставить сервер під час нормалізації, клієнт лише читає. */
  parentId: string | null;
  /** Порядок дітей; задає його лише батько. */
  children: string[];
  node: UiNodeProps;
}

/** Одна сторінка по дроту. `rev` — хеш її рядків: той самий зміст після рестарту дає той самий ETag. */
export interface UiPageLayout {
  id: string;
  rev: string;
  /** Рядок-корінь (`type: 'page'`), дорівнює `id`. */
  root: string;
  nodes: Record<string, UiNodeRow>;
}

/** Сторінка в індексі роутів: усе, що треба меню, крихтам і заголовку, без вузлів. */
export type UiPageInfo = Omit<UiPage, 'children'>;

/** Індекс роутів (shell): модулі, сторінки, назви, scope. Шлеться при підключенні; сторінки — окремо, по одній. */
export interface UiShell {
  /** Хеш змісту: змінився — клієнт перебудовує меню. */
  rev: string;
  /** Назва програми. Чи Mac онлайн і як він зветься — у стейті (`mac.online`, `mac.host`), не тут. */
  app: {
    title: string;
  };
  /** Порядок і назви модулів для бічного меню; сторінки групи system ідуть після них. */
  modules: UiModuleInfo[];
  pages: UiPageInfo[];
  /**
   * Сесія цього клієнта (сервер заповнює на кожен запит). `control: false` — пристрій лише для перегляду: сервер
   * відмовляє в записі (`DEVICE_VIEW_ONLY`), клієнт малює сторінки лише для читання. Немає поля — вважати `control: true`.
   */
  session?: { control: boolean };
}

/** Запит сторінки на не-HTTP каналі (server.sock): `ifRev` збігся — відповідь `layout.notModified` без рядків. */
export interface UiLayoutRequest {
  pageId: string;
  ifRev?: string;
}

/** Модуль у бічному меню: його сторінки йдуть під цим заголовком у порядку списку. */
export interface UiModuleInfo {
  id: string;
  title: string;
  icon: UiIcon;
  /** Системні дозволи Mac, які модуль просить. Mac дає їх лише тоді, коли дозвіл видано системі і користувач лишив його модулю. */
  permissions: MacPermission[];
  /** Модуль вимкнений: пункт меню видно сірим, він не розгортається і не відкривається. Текст — чому. */
  disabled?: string;
  /** `disabled` зі стейту (рядок — чому, null — увімкнений), коли вимкнення залежить від даних чи налаштувань. */
  bind?: import('./state').UiPropsBind;
  /**
   * Модуль-провайдер, під яким сторінки цього модуля стоять у меню (Групи → Telegram). Логіка модуля від нього не
   * залежить; без поля — модуль верхнього рівня.
   */
  parent?: string;
}

/**
 * Системний дозвіл Mac-аппки (зараз усі живуть у правилі sudoers). Систему дозволяє користувач на Mac,
 * модуль лише декларує, що з них йому треба.
 */
export type MacPermission = 'sleepControl' | 'thermalRead';

/** Зміна налаштування з рендерера. */
export interface UiSettingChange {
  module: string;
  key: string;
  value: string | number | boolean | null;
  /**
   * `session` — перевизначення лише для сесії модуля (акордеон «Більше»), не значення за
   * замовчуванням. Без сесії — для наступної; під час сесії сервер приймає його лише на паузі.
   */
  target?: 'session';
  /** Як у `UiSettingTarget.power`. */
  power?: import('./modules').SettingPowerRef;
}

/** Те, що рендерер шле на сервер. */
/**
 * Заголовок Web UI в режимі прев'ю (значення `1`): сервер тоді лише віддає дані, запис — 403 `PREVIEW_READONLY`.
 * Express дає заголовки в нижньому регістрі, тому й назва така.
 */
export const PREVIEW_HEADER = 'x-macontrol-preview';

/**
 * `value` дії — чернетка сесії (`UiActionButton.draft`): рядки з `target: 'session'` до старту не пишуться на сервер
 * і не мають лоадера (owner, 2026-12-10); сервер перевіряє кожне значення за визначенням налаштування і пише його в
 * сесію перед самою дією.
 */
/**
 * Натискання чи зміна з рендерера. `correlationId` — id, який клієнт робить на кожну дію: сервер пише його в журнал
 * Debug, щоб записи клієнта й сервера зійшлися.
 */
export type UiEvent = ({ type: 'action'; action: UiAction; value?: UiSettingChange[] } | { type: 'setting'; change: UiSettingChange }) & { correlationId?: string };
