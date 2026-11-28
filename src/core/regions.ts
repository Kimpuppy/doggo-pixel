// Connected regions on a grid and the neighbour tables searches share. Search order is fixed: some outputs show it.

/** A neighbour table: [dx, dy] steps, in the order a search takes them. */
export type Ways = readonly (readonly [number, number])[];

/** The 4 neighbours: right, left, below, above. */
export const N4: Ways = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** The 8 neighbours: N4, then the corners down right, up right, down left, up left. */
export const N8: Ways = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** The 8 neighbours row by row, as a loop over dy then dx, each from -1 to 1, takes them (the cell itself left out). */
export const N8_ROWS: Ways = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

/** A grid's size and the axes that wrap round (a tiled canvas, as Raster.index reads it). */
export interface Grid {
  w: number;
  h: number;
  wrap?: { x: boolean; y: boolean };
}

/**
 * The cells of `start`'s piece in the order found (last found taken next, neighbours in `ways` order). An unseen neighbour j of i
 * joins when `joins(j, i)`; `start` always joins, unless already seen (then no cells).
 */
export function connected(start: number, grid: Grid, ways: Ways, seen: Uint8Array, joins: (j: number, i: number) => boolean): number[] {
  if (seen[start]) return [];
  const { w, h } = grid;
  const wrapX = grid.wrap?.x === true;
  const wrapY = grid.wrap?.y === true;
  const piece: number[] = [];
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    piece.push(i);
    const x = i % w;
    const y = Math.floor(i / w);
    for (let k = 0; k < ways.length; k++) {
      let nx = x + ways[k][0];
      let ny = y + ways[k][1];
      if (wrapX) nx = ((nx % w) + w) % w;
      if (wrapY) ny = ((ny % h) + h) % h;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (seen[j] || !joins(j, i)) continue;
      seen[j] = 1;
      stack.push(j);
    }
  }
  return piece;
}
