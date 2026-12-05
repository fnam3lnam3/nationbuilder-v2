// Node 25 ships its own experimental global `localStorage` that shadows
// jsdom's and has no methods unless --localstorage-file is set. Install a
// simple in-memory Storage so tests behave the same on every Node version.
class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
}
const storage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
if (typeof window !== 'undefined') Object.defineProperty(window, 'localStorage', { value: storage, configurable: true });
