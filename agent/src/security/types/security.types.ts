/** Що дозволено групі команд у каналі. «Через бот» (підтвердження в Telegram) — наступний крок. */
export type ChannelPolicy = 'allow' | 'deny';

/** Вузол дерева каналів: корінь `all`, групи (Private Networks, Proxy, Telegram, Local) і самі канали. */
export interface SecurityChannel {
  id: string;
  label: string;
  /** Батьківський вузол; лише в кореня його немає. */
  parent?: string;
  /** Каналу ще немає в агенті: вузол видно сірим, налаштувати можна наперед. */
  planned?: boolean;
  /** SF Symbol верхнього пункту навігації вікна (корінь і групи); у вкладених пунктів іконки немає. */
  symbol?: string;
}

/** Група команд, якій канал дозволяє чи забороняє виконуватись. */
export interface CommandGroup {
  id: string;
  label: string;
}

/** Значення для групи у вузлі: своє чи успадковане, і від якого вузла. */
export interface ResolvedPolicy {
  value: ChannelPolicy;
  /** Вузол, де значення задано. */
  from: string;
}
