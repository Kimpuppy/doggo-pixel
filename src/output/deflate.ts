// Our own zlib deflate (RFC 1950/1951) for PNG data, since Node's zlib output varies by version and CPU.
// LZ77 with a hash chain, then one fixed-Huffman block; looser than zlib -9, fine for pixel art's long runs.

const WINDOW = 32768;
const MIN_MATCH = 3;
const MAX_MATCH = 258;
/** Candidates tried per position, and the match length that stops the search early. */
const MAX_CHAIN = 64;
const GOOD_ENOUGH = 128;
const HASH_BITS = 15;

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

/** Bits written least significant first, as deflate packs them. */
class Bits {
  bytes = new Uint8Array(1024);
  length = 0;
  private acc = 0;
  private count = 0;

  put(value: number, bits: number): void {
    this.acc |= value << this.count;
    this.count += bits;
    while (this.count >= 8) {
      this.byte(this.acc & 0xff);
      this.acc >>>= 8;
      this.count -= 8;
    }
  }

  /** A Huffman code, which deflate stores most significant bit first. */
  code(value: number, bits: number): void {
    let reversed = 0;
    for (let i = 0; i < bits; i++) reversed |= ((value >> i) & 1) << (bits - 1 - i);
    this.put(reversed, bits);
  }

  flush(): void {
    if (this.count > 0) this.byte(this.acc & 0xff);
    this.acc = 0;
    this.count = 0;
  }

  byte(b: number): void {
    if (this.length === this.bytes.length) {
      const grown = new Uint8Array(this.bytes.length * 2);
      grown.set(this.bytes);
      this.bytes = grown;
    }
    this.bytes[this.length++] = b;
  }
}

/** A literal byte or the end of the block (256) in the fixed literal/length code. */
function literal(out: Bits, v: number): void {
  if (v < 144) out.code(0x30 + v, 8);
  else if (v < 256) out.code(0x190 + v - 144, 9);
  else if (v < 280) out.code(v - 256, 7);
  else out.code(0xc0 + v - 280, 8);
}

/** The index of the last base not above n. */
function slot(bases: number[], n: number): number {
  let i = bases.length - 1;
  while (bases[i] > n) i--;
  return i;
}

function match(out: Bits, length: number, distance: number): void {
  const l = slot(LEN_BASE, length);
  literal(out, 257 + l);
  if (LEN_EXTRA[l]) out.put(length - LEN_BASE[l], LEN_EXTRA[l]);
  const d = slot(DIST_BASE, distance);
  out.code(d, 5);
  if (DIST_EXTRA[d]) out.put(distance - DIST_BASE[d], DIST_EXTRA[d]);
}

function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; ) {
    // 5552 bytes keep the sums inside 32 bits before the modulo
    const end = Math.min(data.length, i + 5552);
    for (; i < end; i++) {
      a += data[i];
      b += a;
    }
    a %= 65521;
    b %= 65521;
  }
  return ((b << 16) | a) >>> 0;
}

export function zlibDeflate(data: Uint8Array): Uint8Array {
  const out = new Bits();
  out.byte(0x78);
  out.byte(0x9c);
  out.put(1, 1); // the last block
  out.put(1, 2); // fixed Huffman codes

  const head = new Int32Array(1 << HASH_BITS).fill(-1);
  const prev = new Int32Array(WINDOW);
  const hash = (i: number) => ((data[i] << 10) ^ (data[i + 1] << 5) ^ data[i + 2]) & ((1 << HASH_BITS) - 1);
  const insert = (i: number) => {
    if (i + MIN_MATCH > data.length) return;
    const h = hash(i);
    prev[i % WINDOW] = head[h];
    head[h] = i;
  };

  let i = 0;
  while (i < data.length) {
    let bestLength = 0;
    let bestDistance = 0;
    if (i + MIN_MATCH <= data.length) {
      const limit = Math.min(MAX_MATCH, data.length - i);
      let candidate = head[hash(i)];
      for (let tries = 0; candidate >= 0 && i - candidate <= WINDOW && tries < MAX_CHAIN; tries++) {
        let n = 0;
        while (n < limit && data[candidate + n] === data[i + n]) n++;
        if (n > bestLength) {
          bestLength = n;
          bestDistance = i - candidate;
          if (n >= GOOD_ENOUGH) break;
        }
        const next = prev[candidate % WINDOW];
        if (next >= candidate) break;
        candidate = next;
      }
    }
    if (bestLength >= MIN_MATCH) {
      match(out, bestLength, bestDistance);
      for (let k = 0; k < bestLength; k++) insert(i + k);
      i += bestLength;
    } else {
      literal(out, data[i]);
      insert(i);
      i++;
    }
  }
  literal(out, 256);
  out.flush();
  const sum = adler32(data);
  out.byte(sum >>> 24);
  out.byte((sum >>> 16) & 0xff);
  out.byte((sum >>> 8) & 0xff);
  out.byte(sum & 0xff);
  return out.bytes.slice(0, out.length);
}
