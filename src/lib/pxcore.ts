/**
 * 도트 엔진 핵심 (게임천국 tools/px/px-core.js 의 TS 판, 12-15 PIXEL-10 작업자2).
 * 작은 판(Grid)에 1픽셀씩 찍고, 그릴 때 imageSmoothing 을 끈다.
 * 바깥 외곽선 = 닿은 색 × .45 (selout), 명암 = shade(색, <1 어둡게 · >1 밝게).
 */

export type Col = string | null | undefined | false;

export function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgb(a: number[]): string {
  return "#" + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
/** f<1 어둡게, f>1 밝게 */
export function shade(c: string, f: number): string {
  const a = hex(c);
  return f < 1 ? rgb(a.map((v) => v * f)) : rgb(a.map((v) => v + (255 - v) * (f - 1)));
}
export function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  return rgb(x.map((v, i) => v + (y[i] - v) * t));
}

const N4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class Grid {
  w: number;
  h: number;
  p: (string | null)[];
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.p = new Array(w * h).fill(null);
  }
  set(x: number, y: number, c: Col) {
    x = Math.round(x);
    y = Math.round(y);
    if (!c || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.p[y * this.w + x] = c;
  }
  get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.p[y * this.w + x];
  }
  clear(x: number, y: number) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.p[y * this.w + x] = null;
  }
  rect(x: number, y: number, w: number, h: number, c: Col) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
    return this;
  }
  clearRect(x: number, y: number, w: number, h: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.clear(x + i, y + j);
    return this;
  }
  ell(cx: number, cy: number, rx: number, ry: number, c: Col) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    return this;
  }
  tri(pts: [number, number][], c: Col) {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        let s = 0;
        let ok = true;
        for (let i = 0; i < 3; i++) {
          const [ax, ay] = pts[i];
          const [bx, by] = pts[(i + 1) % 3];
          const cr = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
          if (cr !== 0) {
            if (s === 0) s = Math.sign(cr);
            else if (Math.sign(cr) !== s) {
              ok = false;
              break;
            }
          }
        }
        if (ok) this.set(x, y, c);
      }
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Col) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
    return this;
  }
  thick(x0: number, y0: number, x1: number, y1: number, r: number, c: Col) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.ell(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, r, r, c);
    return this;
  }
  /** 바깥 외곽선: 빈 칸 중 그림에 닿은 칸을 col 또는 '닿은 색 × .45' 로 */
  outline(col?: string) {
    const add: [number, number, string][] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        let n: string | null = null;
        for (const [dx, dy] of N4) {
          const c = this.get(x + dx, y + dy);
          if (c && c !== col) {
            n = c;
            break;
          }
        }
        if (n) add.push([x, y, col || shade(n, 0.45)]);
      }
    for (const [x, y, c] of add) this.set(x, y, c);
    return this;
  }
  /** 빛이 왼쪽 위 → 아래·오른쪽 가장자리를 f 만큼 어둡게 */
  shadeEdge(f = 0.8, only?: string) {
    const add: [number, number, string][] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        if (!c || (only && c !== only)) continue;
        if (this.get(x, y + 1) !== c || this.get(x + 1, y) !== c) add.push([x, y, shade(c, f)]);
      }
    for (const [x, y, c] of add) this.p[y * this.w + x] = c;
    return this;
  }
  /** 왼쪽 위 가장자리를 밝게 */
  lightEdge(f = 1.2, only?: string) {
    const add: [number, number, string][] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        if (!c || (only && c !== only)) continue;
        if (this.get(x, y - 1) !== c || this.get(x - 1, y) !== c) add.push([x, y, shade(c, f)]);
      }
    for (const [x, y, c] of add) this.p[y * this.w + x] = c;
    return this;
  }
  flipX() {
    const g = new Grid(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) g.p[y * this.w + (this.w - 1 - x)] = this.p[y * this.w + x];
    return g;
  }
  clone() {
    const g = new Grid(this.w, this.h);
    g.p = this.p.slice();
    return g;
  }
  blit(o: Grid, dx: number, dy: number) {
    for (let y = 0; y < o.h; y++)
      for (let x = 0; x < o.w; x++) {
        const c = o.p[y * o.w + x];
        if (c) this.set(x + dx, y + dy, c);
      }
    return this;
  }
  /** 가까운 이웃 회전 (cx,cy 기준) — 터렛 머리 8방향 */
  rotated(a: number, cx: number, cy: number) {
    const g = new Grid(this.w, this.h);
    const ca = Math.cos(-a);
    const sa = Math.sin(-a);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const sx = Math.floor(cx + dx * ca - dy * sa);
        const sy = Math.floor(cy + dx * sa + dy * ca);
        const c = this.get(sx, sy);
        if (c) g.p[y * this.w + x] = c;
      }
    return g;
  }
  canvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = this.w;
    c.height = this.h;
    const x = c.getContext("2d")!;
    const im = x.createImageData(this.w, this.h);
    for (let i = 0; i < this.p.length; i++) {
      const v = this.p[i];
      if (!v) continue;
      const a = hex(v);
      im.data[i * 4] = a[0];
      im.data[i * 4 + 1] = a[1];
      im.data[i * 4 + 2] = a[2];
      im.data[i * 4 + 3] = v.length > 7 ? parseInt(v.slice(7, 9), 16) : 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
}

/** 4×4 바이어 디더 (0..15) */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function bayer(x: number, y: number) {
  return BAYER[(y & 3) * 4 + (x & 3)] / 16;
}

/** 단색 실루엣 (흰 번쩍임 · 그림자 색) */
const silCache = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
export function silhouette(c: HTMLCanvasElement, color: string): HTMLCanvasElement {
  let m = silCache.get(c);
  if (!m) silCache.set(c, (m = new Map()));
  let s = m.get(color);
  if (!s) {
    s = document.createElement("canvas");
    s.width = c.width;
    s.height = c.height;
    const x = s.getContext("2d")!;
    x.drawImage(c, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = color;
    x.fillRect(0, 0, s.width, s.height);
    m.set(color, s);
  }
  return s;
}
