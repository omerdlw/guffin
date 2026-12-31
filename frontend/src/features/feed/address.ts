import { DISCOVER_HREF } from "@guffin/shared/lib/site";

export const homeRedirect = (url: URL): string | null =>
  url.pathname === "/" && url.searchParams.has("m")
    ? `${DISCOVER_HREF}${url.search}`
    : null;
