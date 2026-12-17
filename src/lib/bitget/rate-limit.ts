/**
 * Pembatas laju sliding-window. Bitget menghitung batas per endpoint per IP
 * (header `x-mbx-used-remain-limit`, ±20/detik untuk endpoint market, 5/detik
 * untuk history-candles) plus 8000/menit total; kita pakai batas lebih rendah.
 */
export class RateLimiter {
  private stamps: number[] = []
  private queue: Promise<void> = Promise.resolve()

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))
  ) {}

  /** Tunggu sampai satu request boleh dikirim. Antrean FIFO. */
  take(): Promise<void> {
    const next = this.queue.then(() => this.acquire())
    this.queue = next.catch(() => {})
    return next
  }

  /** Tahan semua request berikutnya selama `ms` (mis. setelah 429). */
  backoff(ms: number) {
    const until = this.now() + ms
    this.stamps = Array.from({ length: this.max }, () => until - this.windowMs)
  }

  private async acquire() {
    for (;;) {
      const t = this.now()
      this.stamps = this.stamps.filter((s) => t - s < this.windowMs)
      if (this.stamps.length < this.max) {
        this.stamps.push(t)
        return
      }
      await this.sleep(this.windowMs - (t - this.stamps[0]) + 1)
    }
  }
}

/** Cache TTL dengan penggabungan request yang sedang berjalan (tanpa request ganda). */
export class TtlCache<T> {
  private values = new Map<string, { value: T; expires: number }>()
  private inflight = new Map<string, Promise<T>>()

  constructor(
    private readonly maxEntries = 500,
    private readonly now: () => number = Date.now
  ) {}

  get(key: string): T | undefined {
    const hit = this.values.get(key)
    if (!hit) return undefined
    if (hit.expires <= this.now()) {
      this.values.delete(key)
      return undefined
    }
    return hit.value
  }

  set(key: string, value: T, ttlMs: number) {
    if (this.values.size >= this.maxEntries) {
      const oldest = this.values.keys().next().value
      if (oldest !== undefined) this.values.delete(oldest)
    }
    this.values.set(key, { value, expires: this.now() + ttlMs })
  }

  /** Ambil dari cache, atau jalankan `load` sekali walau dipanggil bersamaan. */
  async getOrLoad(key: string, ttlMs: number | ((v: T) => number), load: () => Promise<T>): Promise<T> {
    const cached = this.get(key)
    if (cached !== undefined) return cached
    const running = this.inflight.get(key)
    if (running) return running
    const p = load()
      .then((v) => {
        this.set(key, v, typeof ttlMs === "function" ? ttlMs(v) : ttlMs)
        return v
      })
      .finally(() => this.inflight.delete(key))
    this.inflight.set(key, p)
    return p
  }

  clear() {
    this.values.clear()
  }
}
