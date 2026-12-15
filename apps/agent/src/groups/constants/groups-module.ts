/** Id модуля «Групи»: namespace бота, префікс налаштувань, ключ у /status, джерело його сповіщень. */
export const GROUPS_MODULE = 'groups';

/** Сторінки модуля: керування групою публікації (вона ж головна), список груп за станом, топіки джерел, статистика. */
export const GROUPS_PAGE = 'telegram.manager.overview';
export const GROUPS_LIST_PAGE = 'telegram.manager.groups';
export const GROUPS_TOPICS_PAGE = 'telegram.manager.topics';
export const GROUPS_STATS_PAGE = 'telegram.manager.stats';

/** Пауза між створенням топіків на прив'язці: провайдери лімітують запити в одну групу. */
export const GROUPS_TOPIC_CREATE_PAUSE_MS = 400;
