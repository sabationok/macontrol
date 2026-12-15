/** Адреси Web UI змінилися (або треба надіслати заново): що закріпити в чаті, вирішує підписник. */
export class WebUiAddressesChangedEvent {
  static readonly type = 'webui.addresses.changed';

  /** Готовий HTML закріпленого повідомлення (`webUiPinText`). */
  readonly html: string;
  readonly links: { label: string; url: string }[];
  /** Web UI на Vercel для кнопки «Відкрити»; без нього кнопки немає. */
  readonly webUrl?: string;
  /** Надіслати нове й закріпити, навіть якщо старе на місці (команда `/web`). */
  readonly force: boolean;

  constructor(init: { html: string; links: { label: string; url: string }[]; webUrl?: string; force?: boolean }) {
    this.html = init.html;
    this.links = init.links;
    this.webUrl = init.webUrl;
    this.force = init.force ?? false;
  }
}
