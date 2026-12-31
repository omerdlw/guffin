import type { CSSProperties } from "react";

const CORNER = 20;

const share = (of: number) => Math.round(CORNER * of * 100) / 100;

export const nested = (outer: number, padding: number) =>
  Math.max(0, outer - padding);

export const RADIUS = {
  hair: share(0.1),
  mark: share(0.2),
  xs: share(0.6),
  sm: share(0.8),
  md: CORNER,
  lg: share(1.2),
  shell: CORNER + 12,
  row: nested(CORNER, 4),
  tile: nested(CORNER, 8),
};

export const CORNERS = Object.fromEntries(
  Object.entries(RADIUS).map(([name, value]) => [
    `--corner-${name}`,
    `${value}px`,
  ]),
) as CSSProperties;

export const SWELL_CLIP = "overflow-clip [overflow-clip-margin:5px]";

export const Z_INDEX = Object.freeze({
  BACKGROUND: 0,
  SIDE_PANEL: 85,
  DOCK_BACKDROP: 100,
  DOCK: 110,
  NOTIFICATION: 120,
  SELECT: 150,
  LOADING: 160,
  ERROR_OVERLAY: 170,
  TOOLTIP: 200,
  UI_ELEMENT: 10,
  DOCK_CARD_BACKGROUND: 0,
  DOCK_CARD_CONTENT: 10,
  DOCK_CARD_STACK_BASE: 10,
  DOCK_CARD_BADGE: 20,
  DOCK_CARD_MEDIA: 30,
  DOCK_BREADCRUMBS: 10,
  DOCK_SURFACE_CONTROL: 10,
  DOCK_SURFACE_POPOVER: 30,
} as const);
