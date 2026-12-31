import { fileOf } from "./carry";

const PICTURES = 'img, [style*="background-image"]';

const sourceOf = (node: HTMLElement) =>
  node instanceof HTMLImageElement
    ? node.currentSrc || node.src
    : node.style.backgroundImage;

export function dockShows(): { file: string; src: string } | null {
  const node = document.querySelector<HTMLElement>(
    `.dock-root .dock-picture :is(${PICTURES})`,
  );
  if (!node) return null;
  const src = sourceOf(node).replace(/^url\(["']?|["']?\)$/g, "");
  return { file: fileOf(src), src };
}

export const LEAST = 24;
const NEAR = 5;

export const upright = (width: number, height: number): boolean =>
  height > 0 && width / height > 0.6 && width / height < 0.75;

const pathOf = (link: HTMLAnchorElement): string =>
  link.pathname.replace(/\/$/, "");

export function onShow(
  image: HTMLImageElement,
  fits: (width: number, height: number) => boolean = () => true,
): boolean {
  const { bottom, height, left, right, top, width } =
    image.getBoundingClientRect();
  return (
    width >= LEAST &&
    height >= LEAST &&
    fits(width, height) &&
    image.naturalWidth > 0 &&
    bottom > 0 &&
    top < innerHeight &&
    right > 0 &&
    left < innerWidth &&
    image.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  );
}

function linked(
  path: string,
  link: Element | null,
  fits?: (width: number, height: number) => boolean,
): HTMLImageElement[] {
  const to = path.replace(/\/$/, "");
  const at = link?.getBoundingClientRect();
  const away = (image: HTMLImageElement) => {
    if (!at) return 0;
    const box = image.getBoundingClientRect();
    return Math.hypot(
      box.left + box.width / 2 - at.left - at.width / 2,
      box.top + box.height / 2 - at.top - at.height / 2,
    );
  };
  return [...document.querySelectorAll<HTMLAnchorElement>("a[href]")]
    .filter((other) => pathOf(other) === to)
    .flatMap((other) => [...other.querySelectorAll("img")])
    .filter((image) => onShow(image, fits))
    .sort((a, b) => away(a) - away(b));
}

export const pictureOf = (
  path: string,
  link: Element | null,
): HTMLImageElement | null => linked(path, link)[0] ?? null;

export const posterOf = (path: string): HTMLImageElement | null =>
  linked(path, null, upright)[0] ?? null;

export function linkFor(path: string): HTMLElement | null {
  const inView = (node: Element) => {
    const { bottom, left, right, top, width } = node.getBoundingClientRect();
    return (
      width >= LEAST &&
      bottom > 0 &&
      top < innerHeight &&
      right > 0 &&
      left < innerWidth
    );
  };
  const links = [
    ...document.querySelectorAll<HTMLAnchorElement>("main a[href]"),
  ].filter((link) => pathOf(link) === path.replace(/\/$/, "") && inView(link));
  return (
    links
      .flatMap((link) => [...link.querySelectorAll("img")])
      .find((image) => inView(image)) ??
    links[0] ??
    null
  );
}

export function cornerOf(image: Element, link: Element): number {
  for (
    let node: Element | null = image;
    node && link.contains(node);
    node = node.parentElement
  ) {
    const radius = parseFloat(getComputedStyle(node).borderRadius);
    if (radius > 0) return radius;
  }
  return 0;
}

export function openCard(path: string): void {
  const seat = linkFor(path)?.closest("[data-seat]");
  const lead = seat?.parentElement?.querySelector(":scope > [data-lead]");
  if (!seat || !lead || lead === seat) return;
  lead.removeAttribute("data-lead");
  seat.setAttribute("data-lead", "");
}

export function posterFor(
  path: string,
  link: Element | null,
): HTMLImageElement | null {
  const to = path.replace(/\/$/, "");
  const [nearest] = linked(path, link, upright);
  if (nearest) return nearest;
  let around = link?.parentElement;
  for (let up = 0; around && up < NEAR; up++, around = around.parentElement) {
    const others = [
      ...around.querySelectorAll<HTMLAnchorElement>("a[href]"),
    ].some(
      (other) =>
        /^\/(movie|series)\/[^/]+$/.test(pathOf(other)) && pathOf(other) !== to,
    );
    if (others) return null;
    const found = [...around.querySelectorAll("img")].find(
      (image) => !image.closest("a[href]") && onShow(image, upright),
    );
    if (found) return found;
  }
  return null;
}
