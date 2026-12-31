import { PAGE_EASE, PAGE_FADE_MS } from "./passage";

interface Fade {
  away?: boolean;
  duration: number;
  easing: string;
}

export const PAGE_FADE: Fade = {
  duration: PAGE_FADE_MS,
  easing: PAGE_EASE,
};

export function fadeBlock(block: Element, fade: Fade): Animation[] {
  const { bottom, height, top } = block.getBoundingClientRect();
  const { display } = getComputedStyle(block);
  if (display === "contents")
    return [...block.children].flatMap((child) => fadeBlock(child, fade));
  if (display === "none" || (height > 0 && (bottom <= 0 || top >= innerHeight)))
    return [];
  return [
    block.animate(
      [
        {
          filter: "blur(var(--fade-blur)) opacity(0)",
          offset: fade.away ? 1 : 0,
        },
      ],
      {
        duration: fade.duration,
        easing: fade.easing,
        fill: fade.away ? "forwards" : "backwards",
      },
    ),
  ];
}
