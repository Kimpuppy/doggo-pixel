// A drawing as palette indices: 0 is clear, k + 1 is the palette's k-th key. Colors are looked up only on output.

export class Raster {
  readonly w: number;
  readonly h: number;
  readonly data: Uint16Array;
  /** Pixels drawn outside the canvas (lost), counted for the check. */
  clipped = 0;
  /** One pixel to report every write to (dgpx_steps); a clone doesn't carry it. */
  watch?: { x: number; y: number; seen: (v: number) => void };
  /** A tiled canvas while it is drawn: past an edge of a tiled axis, reads and writes come in on the other side. */
  wrap?: { x: boolean; y: boolean };

  constructor(w: number, h: number, data?: Uint16Array) {
    this.w = w;
    this.h = h;
    this.data = data ?? new Uint16Array(w * h);
  }

  /** The index of (x, y), wrapped round a tiled axis; -1 off the canvas. */
  index(x: number, y: number): number {
    if (this.wrap?.x) x = ((x % this.w) + this.w) % this.w;
    if (this.wrap?.y) y = ((y % this.h) + this.h) % this.h;
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : y * this.w + x;
  }

  get(x: number, y: number): number {
    const i = this.index(x, y);
    return i < 0 ? 0 : this.data[i];
  }

  set(x: number, y: number, v: number): void {
    const i = this.index(x, y);
    if (i >= 0) {
      this.data[i] = v;
      if (this.watch && i === this.watch.y * this.w + this.watch.x) this.watch.seen(v);
    } else if (v !== 0) this.clipped++;
  }

  clone(): Raster {
    return new Raster(this.w, this.h, this.data.slice());
  }

  /** The pixels of `src` that aren't clear, with its top-left at (x, y). */
  blit(src: Raster, x: number, y: number): void {
    for (let sy = 0; sy < src.h; sy++) {
      for (let sx = 0; sx < src.w; sx++) {
        const v = src.data[sy * src.w + sx];
        if (v !== 0) this.set(x + sx, y + sy, v);
      }
    }
  }

  equals(other: Raster): boolean {
    return this.w === other.w && this.h === other.h && this.data.every((v, i) => v === other.data[i]);
  }

  map(fn: (v: number) => number): Raster {
    return new Raster(this.w, this.h, this.data.map(fn));
  }

  flipX(): Raster {
    const out = new Raster(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out.data[y * this.w + x] = this.data[y * this.w + (this.w - 1 - x)];
    return out;
  }

  flipY(): Raster {
    const out = new Raster(this.w, this.h);
    for (let y = 0; y < this.h; y++) out.data.set(this.data.subarray((this.h - 1 - y) * this.w, (this.h - y) * this.w), y * this.w);
    return out;
  }

  /** A quarter turn clockwise. */
  rot90(): Raster {
    const out = new Raster(this.h, this.w);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out.data[x * out.w + (this.h - 1 - y)] = this.data[y * this.w + x];
    return out;
  }

  /** The same drawing with n clear pixels added on every side. */
  pad(n: number): Raster {
    const out = new Raster(this.w + 2 * n, this.h + 2 * n);
    out.blit(this, n, n);
    return out;
  }
}

/** An asset's frames side by side, left to right, as one picture. */
export function strip(b: { w: number; h: number; frames: Raster[] }): Raster {
  const out = new Raster(b.w * b.frames.length, b.h);
  b.frames.forEach((f, i) => out.blit(f, i * b.w, 0));
  return out;
}

/** A picture n times as big, each pixel a block of n by n. */
export function scale(r: Raster, n: number): Raster {
  const out = new Raster(r.w * n, r.h * n);
  for (let y = 0; y < r.h; y++) {
    const row = y * n * out.w;
    let at = row;
    for (let x = 0; x < r.w; x++) {
      const v = r.data[y * r.w + x];
      for (let k = 0; k < n; k++) out.data[at++] = v;
    }
    for (let k = 1; k < n; k++) out.data.copyWithin(row + k * out.w, row, row + out.w);
  }
  return out;
}
