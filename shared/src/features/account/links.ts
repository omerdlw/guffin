export const LINKS_MAX = 5;

export const LINK_LENGTH_MAX = 200;

export const LOCATION_LENGTH_MAX = 60;

const site = (label: string, slug: string, ...hosts: string[]) => ({
  hosts,
  icon: `simple-icons:${slug}`,
  label,
});

const SITES = [
  site("Instagram", "instagram", "instagram.com"),
  site("X", "x", "x.com", "twitter.com"),
  site("Letterboxd", "letterboxd", "letterboxd.com", "boxd.it"),
  site("TikTok", "tiktok", "tiktok.com"),
  site("YouTube", "youtube", "youtube.com", "youtu.be"),
  site("GitHub", "github", "github.com"),
  site("LinkedIn", "linkedin", "linkedin.com"),
  site("Threads", "threads", "threads.net", "threads.com"),
  site("Bluesky", "bluesky", "bsky.app"),
  site("Facebook", "facebook", "facebook.com"),
  site("Discord", "discord", "discord.gg", "discord.com"),
  site("Twitch", "twitch", "twitch.tv"),
  site("Reddit", "reddit", "reddit.com"),
  site("Spotify", "spotify", "spotify.com"),
  site("IMDb", "imdb", "imdb.com"),
];

export interface ProfileLink {
  icon: string;
  label: string;
  site: boolean;
  url: string;
}

export function normalizeLink(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`,
    );
  } catch {
    return null;
  }
  const open = url.protocol === "https:" || url.protocol === "http:";
  if (!open || url.username || url.password) return null;
  if (!/\.[a-z][a-z0-9-]*$/i.test(url.hostname)) return null;
  return url.href.length <= LINK_LENGTH_MAX ? url.href : null;
}

export function profileLink(url: string): ProfileLink | null {
  const href = normalizeLink(url);
  if (!href) return null;
  const host = new URL(href).hostname.replace(/^www\./, "");
  const known = SITES.find(({ hosts }) =>
    hosts.some((name) => host === name || host.endsWith(`.${name}`)),
  );
  return {
    icon: known?.icon ?? "solar:link-bold",
    label: known?.label ?? host,
    site: Boolean(known),
    url: href,
  };
}
