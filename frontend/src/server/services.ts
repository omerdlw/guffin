import type { services } from "@guffin/backend/app";
import { pickAmbientPalette } from "@omerdlw/core/ambient/server";
import { reads } from "./backend.server";

export type {
  OutsideRating,
  RatedKind,
  TomatoTier,
} from "@guffin/backend/lib/mdblist";
export type { SitemapSources } from "@guffin/backend/lib/sitemap";

const backend = reads<typeof services>("services");

const inOneColour =
  (read: typeof backend.getAmbientPalette) => async (url: string | null) => {
    const palette = await read(url);
    return palette && pickAmbientPalette(palette);
  };

export const getAmbientPalette = inOneColour(backend.getAmbientPalette);
export const getCoverPalette = inOneColour(backend.getCoverPalette);

export const {
  getBackdropFocus,
  getFilmLogos,
  getLogoInk,
  getMovieAwards,
  getMovieDetails,
  getMovieImages,
  getOutsideRatings,
  getPersonAwards,
  getSeasonCounts,
  getSeasonDetails,
  getSeriesAwards,
  getSeriesDetails,
  getSitemapSources,
  getTitleLogo,
} = backend;
