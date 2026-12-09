/** Тиск на памʼять, як його показує macOS: норма, жовтий (попередження), червоний (критичний). */
export type MemoryPressure = 'normal' | 'yellow' | 'red';

/** Програма разом зі своїми процесами (все з одного `.app`) або окремий процес поза програмами. */
export interface MemoryApp {
  /** Стабільний ключ: з назви програми, для id вузла і дії «Закрити». */
  key: string;
  title: string;
  bytes: number;
  processes: number;
  /** Шлях до `.app` для закриття; null — процес поза програмою, закривати нічого. */
  bundlePath: string | null;
  /** Сам MaControl (сервер і воркер): закрити не можна. */
  self: boolean;
  /** Процеси групами для сторінки програми (node — за проєктом); порожньо від старого воркера. */
  groups: MemoryGroup[];
}

/** Група процесів програми: проєкт node або процеси з однією назвою. */
export interface MemoryGroup {
  /** Стабільний ключ у межах програми: для id сторінки групи. */
  key: string;
  title: string;
  bytes: number;
  processes: number;
  largest: { title: string; bytes: number } | null;
  /** Найбільші процеси групи; порожньо від воркера до 0.9. */
  members: MemoryProcess[];
}

/** Процес групи (контракт `MemoryReportProcess`). */
export interface MemoryProcess {
  name: string;
  args: string;
  folder: string | null;
  bytes: number;
  /** Unix-час старту, секунди. */
  startedAt: number | null;
}

/** Один замір памʼяті Mac. Байти. */
export interface MemorySample {
  /** ISO. */
  at: string;
  pressure: MemoryPressure;
  totalBytes: number;
  usedBytes: number;
  compressedBytes: number;
  swapUsedBytes: number;
  /** 0 — своп ще не виділено. */
  swapTotalBytes: number;
  /** За спаданням `bytes`: усі, що прислав воркер (він шле верх списку). */
  top: MemoryApp[];
}
