import { definePreferences } from "@omerdlw/core/persist";
import { usePreferences } from "@omerdlw/core/preferences";

const REGION_CODE = /^[A-Z]{2}$/;

const FALLBACK_REGION = "US";

const regionOf = (value: unknown): string | null =>
  typeof value === "string" && REGION_CODE.test(value) ? value : null;

export const watchRegionPreference = definePreferences<string | null>({
  key: "guffin:watch-region",
  defaults: null,
  migrate: regionOf,
  validate: regionOf,
});

function deviceRegion(): string | null {
  const language = typeof navigator === "undefined" ? "" : navigator.language;
  return regionOf(language.split("-")[1]?.toUpperCase());
}

export function useWatchRegion(
  codes: readonly string[],
): readonly [string, (code: string) => void] {
  const [saved, save] = usePreferences(watchRegionPreference);
  const region =
    [saved, deviceRegion(), FALLBACK_REGION].find(
      (code) => code !== null && codes.includes(code),
    ) ??
    codes[0] ??
    "";
  return [region, save];
}
