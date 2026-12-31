import {
  AMBIENT_ANALYSIS_VERSION,
  AmbientDecoderMissingError,
  type AmbientPalette,
  extractAmbientPalette,
  isPublicImageUrl,
  sharpDecoder,
} from "@omerdlw/core/ambient/server";
import { report } from "@omerdlw/core/utils";
import {
  CENTRE,
  FOCUS_HEIGHT,
  FOCUS_WIDTH,
  focusOf,
} from "@guffin/shared/features/detail/focus";
import { AMBIENT_ANALYSIS } from "@guffin/shared/lib/site";
import {
  type LogoInk,
  pickLogo,
  type TitleLogo,
  TMDB_IMAGE_BASE_URL,
  tmdbImageUrl,
} from "@guffin/shared/lib/tmdb";
import { cached } from "#lib/cache";
import { readLogoPixels } from "#lib/logo";
import { publicFetch } from "#lib/public.fetch";

const IMAGE_HOST = new URL(TMDB_IMAGE_BASE_URL).hostname;

const PALETTE_VERSION = `ambient-v${AMBIENT_ANALYSIS_VERSION}-${AMBIENT_ANALYSIS.ground}`;

const PALETTE_TIMEOUT_MS = 3_000;

class NoPalette extends Error {}

const paletteOf = cached(
  PALETTE_VERSION,
  async (url: string): Promise<AmbientPalette> => {
    const palette = await extractAmbientPalette(url, {
      analysis: AMBIENT_ANALYSIS,
      allow: (target) =>
        target.protocol === "https:" && target.hostname === IMAGE_HOST,
      timeoutMs: PALETTE_TIMEOUT_MS,
    });
    if (!palette) throw new NoPalette(url);
    return palette;
  },
);

async function analysed<T>(
  name: string,
  fallback: T,
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AmbientDecoderMissingError) report(name, error);
    return fallback;
  }
}

export async function getAmbientPalette(
  url: string | null,
): Promise<AmbientPalette | null> {
  if (!url) return null;
  return analysed<AmbientPalette | null>("Ambient", null, () => paletteOf(url));
}

const backdropFocusOf = cached(
  "backdrop-focus-v1",
  async (url: string): Promise<number> => {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(PALETTE_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Backdrop ${response.status}`);
    const { default: sharp } = await import("sharp");
    const pixels = await sharp(await response.arrayBuffer())
      .resize(FOCUS_WIDTH, FOCUS_HEIGHT, { fit: "fill" })
      .removeAlpha()
      .toColourspace("srgb")
      .raw()
      .toBuffer();
    return focusOf(pixels);
  },
);

export async function getBackdropFocus(path: string | null): Promise<number> {
  const url = tmdbImageUrl("backdrop", path, "w300");
  if (!url) return CENTRE;
  return analysed("Focus", CENTRE, () => backdropFocusOf(url));
}

const COVER_SECONDS = 60 * 60;

const coverPaletteOf = cached(
  `cover-${PALETTE_VERSION}`,
  (url: string) =>
    analysed<AmbientPalette | null>("Cover", null, () =>
      extractAmbientPalette(url, {
        allow: isPublicCover,
        analysis: AMBIENT_ANALYSIS,
        fetch: publicFetch,
        timeoutMs: PALETTE_TIMEOUT_MS,
      }),
    ),
  { seconds: COVER_SECONDS },
);

const isPublicCover = (url: URL): boolean =>
  url.protocol === "https:" && url.port === "" && isPublicImageUrl(url);

export async function getCoverPalette(
  url: string | null,
): Promise<AmbientPalette | null> {
  if (!url || !URL.canParse(url)) return null;
  const target = new URL(url);
  if (target.hostname === IMAGE_HOST) return getAmbientPalette(url);
  return isPublicCover(target) ? coverPaletteOf(url) : null;
}

const LOGO_SAMPLE = 32;

const logoReadingOf = cached("logo-reading-v1", async (path: string) => {
  const url = tmdbImageUrl("logo", path, "w92");
  if (!url) throw new Error(`Logo ${path}`);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(PALETTE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Logo ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return readLogoPixels(await sharpDecoder(bytes, LOGO_SAMPLE));
});

export async function getLogoInk(path: string | null): Promise<LogoInk> {
  if (!path) return "own";
  return analysed<LogoInk>(
    "LogoInk",
    "own",
    async () => (await logoReadingOf(path)).ink,
  );
}

const isVector = (path: string) => path.toLowerCase().endsWith(".svg");

export async function getTitleLogo(
  logos: Parameters<typeof pickLogo>[0],
): Promise<TitleLogo | null> {
  const logo = pickLogo(logos);
  if (!logo) return null;
  const mono =
    isVector(logo.path) &&
    (await analysed(
      "TitleLogo",
      false,
      async () => (await logoReadingOf(logo.path)).flat,
    ));
  return { ...logo, mono };
}
