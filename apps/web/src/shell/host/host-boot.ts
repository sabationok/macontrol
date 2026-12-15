/** Подія, коли скрипт Telegram довантажився: хуки й адаптер перечитують хост. */
export const TELEGRAM_READY_EVENT = 'telegramready';
export const TELEGRAM_WEB_APP_SCRIPT = 'https://telegram.org/js/telegram-web-app.js';

/**
 * До першого малювання (у `<head>`): Telegram передає Mini App параметри запуску в `#tgWebAppData=…` (а його скрипт
 * зберігає їх у sessionStorage на переходи). Лише тоді ставимо `html[data-embed="telegram"]` і вантажимо скрипт
 * Telegram; у звичайному браузері — нічого. Остаточно хост підтверджує непорожній `initData` (`detectHost`): немає —
 * атрибут знімається.
 */
export const HOST_BOOT_SCRIPT = `(function(){try{
var launched=(location.hash||'').indexOf('tgWebAppData=')>=0||!!sessionStorage.getItem('__telegram__initParams');
if(!launched)return;
var html=document.documentElement;html.dataset.embed='telegram';
var s=document.createElement('script');s.src='${TELEGRAM_WEB_APP_SCRIPT}';
s.onload=function(){var w=window.Telegram&&window.Telegram.WebApp;if(!w||!w.initData)delete html.dataset.embed;window.dispatchEvent(new Event('${TELEGRAM_READY_EVENT}'));};
s.onerror=function(){delete html.dataset.embed;window.dispatchEvent(new Event('${TELEGRAM_READY_EVENT}'));};
document.head.appendChild(s);
}catch(e){}})();`;
