import type { SentenceValue } from "@omerdlw/core/spotlight";
import { accountHref, DISCOVER_HREF } from "@guffin/shared/lib/site";
import { foldText } from "@guffin/shared/features/search/model";

interface Place {
  icon: string;
  key: string;
  label: string;
  page?: string;
}

const PUBLIC: readonly (Place & { href: string })[] = [
  { href: "/", icon: "solar:home-2-linear", key: "home", label: "Home" },
  {
    href: DISCOVER_HREF,
    icon: "solar:compass-linear",
    key: "discover",
    label: "Discover",
  },
];

const OWN: readonly (Place & { page: string })[] = [
  {
    icon: "solar:user-circle-linear",
    key: "profile",
    label: "Your profile",
    page: "",
  },
  {
    icon: "solar:calendar-linear",
    key: "diary",
    label: "Your diary",
    page: "/diary",
  },
  {
    icon: "solar:bookmark-linear",
    key: "watchlist",
    label: "Your watchlist",
    page: "/watchlist",
  },
  {
    icon: "solar:list-linear",
    key: "lists",
    label: "Your lists",
    page: "/lists",
  },
  {
    icon: "solar:settings-linear",
    key: "settings",
    label: "Your settings",
    page: "/edit",
  },
];

const PLACE_MIN = 2;

export function placeHref(key: string, username: string | null): string | null {
  const shared = PUBLIC.find((place) => place.key === key);
  if (shared) return shared.href;
  const own = OWN.find((place) => place.key === key);
  return own && username ? `${accountHref(username)}${own.page}` : null;
}

export function findPlaces(
  query: string,
  username: string | null,
): { exact: SentenceValue[]; near: SentenceValue[] } {
  const wanted = foldText(query).trim();
  const places = [...PUBLIC, ...(username ? OWN : [])].map(
    ({ icon, key, label }) => ({
      name: foldText(label).replace(/^your /, ""),
      value: {
        detail: "Page",
        icon,
        key: `place:${key}`,
        kind: "place",
        label,
      },
    }),
  );
  if (!wanted) return { exact: places.map(({ value }) => value), near: [] };
  if (wanted.length < PLACE_MIN) return { exact: [], near: [] };
  const typed = wanted.replace(/^(?:your|my) /, "");
  const isExact = (name: string) => name === typed;
  return {
    exact: places.filter(({ name }) => isExact(name)).map(({ value }) => value),
    near: places
      .filter(({ name }) => !isExact(name) && name.startsWith(typed))
      .map(({ value }) => value),
  };
}
