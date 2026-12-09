/** Ковзне вікно лічильників: кожен приймається один раз; надто старий — відмова. Запити можуть прийти не по черзі. */
export class ReplayWindow {
  private _max = 0;
  private readonly _seen = new Set<number>();
  private readonly _size: number;

  constructor(size = 1024) {
    this._size = size;
  }

  accept(counter: number): boolean {
    if (counter < 1 || counter <= this._max - this._size || this._seen.has(counter)) return false;
    this._seen.add(counter);
    if (counter > this._max) {
      this._max = counter;
      for (const old of this._seen) if (old <= this._max - this._size) this._seen.delete(old);
    }
    return true;
  }
}
