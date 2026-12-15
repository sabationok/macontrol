/**
 * Захист сповіщення від повтору: один ключ не йде частіше, ніж раз на `windowSec` секунд, і це переживає рестарт.
 * Ключ — що саме те саме сповіщення (`memory.bigApp|Safari`, `ending.awake|<кінець сесії>`).
 */
export class TelegramNoticeDedupeDto {
  key!: string;
  windowSec!: number;
}
