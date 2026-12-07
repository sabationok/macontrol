/** Байти по напрямах: прийнято і віддано. */
export interface TrafficBytes {
  in: number;
  out: number;
}

/** Байти за період: прийнято, віддано і з них через дорогу мережу. */
export interface TrafficTotals extends TrafficBytes {
  costly: number;
}

/** Сьогодні і вчора за локальним днем Mac. */
export interface TrafficDays {
  today: TrafficTotals;
  yesterday: TrafficTotals;
}

/** Програма за сьогодні (локальний день Mac). */
export interface TrafficAppUsage extends TrafficTotals {
  name: string;
}
