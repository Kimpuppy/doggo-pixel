/** A path with forward slashes, as answers and stored keys write it on every platform. */
export const fwd = (p: string) => p.replace(/\\/g, "/");
