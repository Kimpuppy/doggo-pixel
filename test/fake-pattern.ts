// What test/fake-provider.ts draws: one palette index per cell, no two neighbors alike so dgpx_import finds the grid.
// Kept apart so a test can read it without running the provider.
export const PATTERN = [
  [0, 1, 0, 2],
  [1, 2, 1, 0],
  [2, 0, 2, 1],
  [0, 2, 1, 0],
];
