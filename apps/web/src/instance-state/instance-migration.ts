/**
 * Одноразовий перенос старих ключів у `macontrol:instance:<path>`. Без імпортів: функція переноситься в pre-paint
 * скрипт через `toString()` (`shell/theme-boot.ts`), тож тут лише `var` і вбудовані API.
 * Ключ Umbra (`macontrol:theme`, `…:wallpaper`, `…:wallpaper-photo`, `…:accent`) йде тим самим шляхом; значення
 * переноситься як є (рядок), старий ключ видаляється.
 */
export const INSTANCE_MOVES: ReadonlyArray<readonly [string, string]> = [
  ['macontrol:client:notice.pair.telegram', 'macontrol:instance:notice.pair.telegram'],
  ['macontrol:theme', 'macontrol:instance:theme'],
  ['macontrol:wallpaper', 'macontrol:instance:wallpaper'],
  ['macontrol:wallpaper-photo', 'macontrol:instance:wallpaper-photo'],
  ['macontrol:accent', 'macontrol:instance:accent'],
];

export function migrateLocalStorage(moves: ReadonlyArray<readonly [string, string]>): void {
  try {
    for (var i = 0; i < moves.length; i++) {
      var from = moves[i][0];
      var to = moves[i][1];
      var old = localStorage.getItem(from);
      if (old === null) continue;
      if (localStorage.getItem(to) === null) localStorage.setItem(to, old);
      localStorage.removeItem(from);
    }
  } catch (_error) {
    // Сховище недоступне (приватний режим): нема чого переносити.
  }
}
