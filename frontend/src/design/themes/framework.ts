import { ambientTheme } from "@omerdlw/core/ambient";
import { controlsTheme } from "@omerdlw/core/controls";
import { errorTheme } from "@omerdlw/core/error";
import { defineTheme, type ThemeIcons } from "@omerdlw/core/theme";
import { Z_INDEX } from "@/design/tokens/shape";
import { spotlightThemeConfig } from "@/design/themes/spotlight";
import { dockThemeConfig } from "@/design/themes/dock";
import { CHOSEN } from "@/design/tokens/surface";

export const FRAMEWORK_ICONS: ThemeIcons = Object.freeze({
  back: "solar:alt-arrow-left-linear",
  close: "solar:close-bold",
  danger: "solar:danger-triangle-bold",
  error: "solar:danger-circle-bold",
  forbidden: "solar:forbidden-circle-bold",
  forward: "solar:rewind-10-seconds-forward-bold",
  next: "solar:alt-arrow-right-linear",
  pause: "mdi:pause",
  pip: "solar:pip-bold",
  play: "mdi:play",
  repeat: "solar:repeat-bold",
  rewind: "solar:rewind-10-seconds-back-bold",
  volumeLoud: "solar:volume-loud-bold",
  volumeMuted: "solar:volume-cross-bold",
  volumeSmall: "solar:volume-small-bold",
  wifi: "lucide:wifi",
  wifiOff: "lucide:wifi-off",
});

const ambientThemeConfig = defineTheme(ambientTheme, {
  slots: {
    transition: "",
  },
});

const controlsThemeConfig = defineTheme(controlsTheme, {
  slots: {
    rail: "pointer-events-none fixed hidden w-max max-w-[calc(100vw-8px)] lg:block",
    stack:
      "pointer-events-auto flex w-max max-w-full flex-col-reverse gap-y-1 data-[side=left]:items-end data-[side=right]:items-start",
  },
  styles: {
    rail: { zIndex: Z_INDEX.DOCK },
  },
});

const errorThemeConfig = defineTheme(errorTheme, {
  slots: {
    screen: "w-screen h-screen flex flex-col gap-2.5 center bg-ui-danger/10",
    icon: "bg-ui-control text-ui-foreground flex size-12 items-center justify-center rounded-full ring-1 ring-inset ring-ui-border text-heading font-bold",
    title: "text-title",
    retryButton: `relative center h-ui-md rounded-ui-md px-5 text-ui-md font-medium ${CHOSEN}`,
  },
});

export const themes = Object.freeze([
  errorThemeConfig,
  ambientThemeConfig,
  controlsThemeConfig,
  dockThemeConfig,
  spotlightThemeConfig,
]);
