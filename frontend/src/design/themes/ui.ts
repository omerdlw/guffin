import {
  carousel,
  codeInput,
  defineTheme,
  dialog,
  drawer,
  menu,
  segmented,
  select,
  sidePanel,
  toaster,
} from "@omerdlw/ui-sdk";
import { PANE, SCRIM } from "@/design/tokens/surface";

const CLOSE = "rounded-ui-sm";

export const uiThemes = [
  defineTheme(carousel, { look: { arrow: "rounded-ui-md" } }),
  defineTheme(drawer, { look: { close: CLOSE } }),
  defineTheme(sidePanel, { look: { close: CLOSE } }),
  defineTheme(menu, {
    look: {
      root: `max-w-sm min-w-64 rounded-ui-md ${PANE} shadow-(shadow:--shadow-floating)`,
      header: "gap-3 mx-2 px-0 pt-2 pb-2",
      list: "p-2",
      highlight: "rounded-ui-xs",
      item: "rounded-ui-xs font-medium text-ui-foreground-muted data-active:text-ui-foreground data-danger:text-ui-danger",
    },
  }),
  defineTheme(select, {
    look: {
      popup: `rounded-ui-md ${PANE}`,
      list: "p-2",
      highlight: "rounded-ui-xs",
      option: "rounded-ui-xs",
    },
  }),
  defineTheme(codeInput, {
    look: { slot: "data-active:ring-1 data-active:ring-ui-border-strong" },
  }),
  defineTheme(dialog, { look: { backdrop: SCRIM, close: CLOSE } }),
  defineTheme(toaster, { look: { toast: PANE } }),
  defineTheme(segmented, {
    motion: { label: { press: { scale: 1, spring: "touch" } } },
  }),
];
