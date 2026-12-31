export const STALE_HEADER = "x-stale-pages";

export const endpointOf = (name: string): string =>
  name
    .replace(/Action$/, "")
    .replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

export type Remote<T> = {
  [
    K in keyof T as T[K] extends (...args: never[]) => unknown ? K : never
  ]: T[K] extends (...args: infer A) => infer R
    ? (...args: A) => Promise<Awaited<R>>
    : never;
};
