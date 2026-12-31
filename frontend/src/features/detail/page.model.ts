import {
  REVIEW_ICON,
  REVIEW_ICON_LINEAR,
} from "@guffin/shared/features/reviews/model";
import type { ReactNode } from "react";
import { headlineClass } from "@/design/tokens";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { personHref } from "@guffin/shared/lib/site";
import { type MediaCardAspect } from "@/design/primitives/media-card";

export const CAST_SEATS = [
  { order: 2, x: 0 },
  { order: 1, x: -27 },
  { order: 3, x: 27 },
  { order: 0, x: -42 },
  { order: 4, x: 42 },
] as const;

export const titleClass = (title: string) => headlineClass(title, TITLE_LIMITS);

export const CAST = {
  section: "relative z-11 flex w-full flex-col",
  stack: "cast-stack relative isolate z-1 flex w-full @container",
  seat: "cast-seat relative min-w-0 px-[0.5cqi] nth-4:ps-0 last:pe-0",
  holder: "relative size-full",
  foot: "cast-foot",
  roll: "flex min-w-0 flex-wrap items-baseline justify-center gap-x-2.5 gap-y-1 text-center uppercase",
} as const;

export interface WallPicture {
  crossOrigin?: "anonymous";
  full: string | null;
  path: string;
  sizes?: string;
  src: string | null;
  srcSet?: string;
}

export interface WallSet {
  aspect: MediaCardAspect;
  key: string;
  label: string;
  noun: string;
  pictures: WallPicture[];
  pickable: boolean;
}

export interface FactName {
  href?: string;
  image?: string | null;
  text: string;
}

export interface Fact {
  label: string;
  value: (index: number) => ReactNode;
}

export const WALL_SIZES: Record<"poster" | "video", string> = {
  poster:
    "(min-width: 1536px) 12vw, (min-width: 1024px) 16vw, (min-width: 640px) 25vw, 33vw",
  video:
    "(min-width: 1536px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
};

export const toFactName = (person: {
  id: number;
  name: string;
  profilePath?: string | null;
}): FactName => ({
  href: personHref(person.id),
  image: tmdbImageUrl("profile", person.profilePath, "h632"),
  text: person.name,
});

export const TITLE_LIMITS = [26, 37, 49] as const;

export const COLLECTION_ICONS = {
  like: { off: "solar:heart-linear", on: "solar:heart-bold" },
  watched: { off: "solar:eye-linear", on: "solar:eye-bold" },
  watchlist: { off: "solar:bookmark-linear", on: "solar:bookmark-bold" },
  diary: { off: "solar:notebook-linear", on: "solar:notebook-bold" },
  list: { off: "solar:list-plus-bold", on: "solar:list-check-bold" },
  providers: { off: "solar:tv-linear", on: "solar:tv-bold" },
  awards: { off: "solar:cup-star-linear", on: "solar:cup-star-bold" },
  reviews: { off: REVIEW_ICON_LINEAR, on: REVIEW_ICON },
  seasons: {
    off: "solar:layers-minimalistic-linear",
    on: "solar:layers-minimalistic-bold",
  },
};

export interface DetailMaker {
  href: string;
  label: "Network" | "Studio";
  logoPath: string | null;
  name: string;
}
