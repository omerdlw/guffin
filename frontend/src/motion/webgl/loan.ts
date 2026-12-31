import type { Projector, Stance } from "./projector";

export interface Live {
  canvas: HTMLCanvasElement;
  host: HTMLElement;
  projector: Projector;
  src: string;
  again: (own: {
    canvas: HTMLCanvasElement;
    focus?: number;
    image: HTMLImageElement;
    onFail: () => void;
    onLive: () => void;
    src: string;
    stance: Stance;
  }) => Live;
}

type Take = (live: Live) => void;

interface Loan {
  live: Live;
  orphan: boolean;
  take: Take | null;
}

const HOST = "[data-live]";

const hung = new WeakMap<Element, Live>();

const kept = new WeakSet<Live>();

let loan: Loan | null = null;

export function hang(live: Live): void {
  live.host.dataset.live = "";
  hung.set(live.host, live);
}

export function hungIn(screen: Element): Live | null {
  const host = screen.querySelector(HOST);
  return (host && hung.get(host)) ?? null;
}

export function release(live: Live): boolean {
  if (hung.get(live.host) === live) hung.delete(live.host);
  if (kept.has(live)) return false;
  if (loan?.live !== live) return true;
  loan.orphan = true;
  return false;
}

export function lend(screen: Element): Live | null {
  const live = hungIn(screen);
  if (!live || loan || !live.projector.alive()) return null;
  loan = { live, orphan: false, take: null };
  live.projector.rest();
  return live;
}

export function expect(src: string, take: Take): (() => void) | null {
  const asked = loan;
  if (!asked || asked.live.src !== src || !asked.live.projector.alive())
    return null;
  asked.take = take;
  return () => {
    if (asked.take === take) asked.take = null;
  };
}

export const awaited = (): boolean => Boolean(loan?.take);

export function deliver(): void {
  const done = loan;
  if (!done) return;
  loan = null;
  const { live, orphan, take } = done;
  if (take) return take(live);
  if (!orphan && live.host.isConnected) {
    live.host.append(live.canvas);
    live.canvas.removeAttribute("style");
    live.projector.pose(null);
    live.projector.sharpen();
    return;
  }
  live.projector.stop();
  live.canvas.remove();
}

export function keep(screen: Element): Live | null {
  const live = hungIn(screen);
  if (!live || loan || !live.projector.alive()) return null;
  kept.add(live);
  live.projector.rest();
  return live;
}

export function giveBack(live: Live): boolean {
  if (!live.host.isConnected || !live.projector.alive()) return false;
  kept.delete(live);
  live.host.append(live.canvas);
  hang(live);
  live.projector.pose(null);
  return true;
}

export function dispose(live: Live): void {
  if (loan?.live === live) loan = null;
  live.projector.stop();
  live.canvas.remove();
}

export function offer(live: Live): void {
  loan = { live, orphan: true, take: null };
}
