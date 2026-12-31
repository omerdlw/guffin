import { dockTheme } from "@omerdlw/core/dock";
import { defineTheme } from "@omerdlw/core/theme";
import { SKELETON } from "@/design/primitives/skeleton";
import {
  FLOAT_CONTROL,
  PANE,
  SCRIM,
  WELL,
  WELL_CHOSEN,
  WELL_CONTROL,
} from "@/design/tokens/surface";
import { RADIUS, SWELL_CLIP, Z_INDEX } from "@/design/tokens/shape";
import { dockMotion } from "./dock.motion";

const INNER = "rounded-ui-md";

const CHROME = { size: "size-9", text: "data-[text=true]:h-9" } as const;

const CONTROL_BUTTON = `center relative ${CHROME.size} shrink-0 ${FLOAT_CONTROL}`;

const MEDIA_BUTTON = `center relative h-ui-sm rounded-ui-sm select-none ${WELL_CONTROL} ${WELL_CHOSEN}`;

const HOLD_LIGHT =
  "pointer-events-none absolute inset-1.5 bg-ui-control-hover opacity-0 soft-fade";
const HOLD_PILL = `dock-resident center rounded-shell text-ui-md font-semibold whitespace-nowrap text-ui-foreground ${PANE}`;

export const dockThemeConfig = defineTheme(dockTheme, {
  slots: {
    stack:
      "dock-root @container fixed inset-s-0 inset-e-(--split,0px) bottom-1 mx-auto touch-manipulation select-none",
    backdrop: `fixed inset-0 cursor-pointer ${SCRIM}`,

    card: [
      `dock-card group @container absolute h-auto w-full overflow-clip rounded-shell p-3 cursor-pointer ${PANE}`,
      "data-[anchored=true]:cursor-default",
      "data-[placement=top]:inset-0 data-[placement=top]:h-full data-[placement=bottom]:bottom-0 data-[placement=float]:top-0 data-[placement=float]:[#dock-card-stack[data-controls-hidden=false]_&]:h-full",
    ].join(" "),
    cardContent: `flow-root w-full ${SWELL_CLIP}`,
    cardSurface: `w-full ${SWELL_CLIP} ${INNER}`,
    cardStandard: "w-full",
    cardHud:
      "relative flex w-full items-center justify-between data-[placement=surface]:absolute data-[placement=surface]:inset-x-0 data-[placement=surface]:bottom-0 data-[placement=surface]:z-10",
    cardBody: "relative flex h-auto w-full flex-col gap-2.5",
    cardFooter: "relative w-full overflow-visible has-[>:empty]:hidden",
    cardAction: "flow-root overflow-visible",

    bannerRoot:
      "pointer-events-none absolute inset-0 overflow-hidden select-none",
    bannerSharpImage: "absolute inset-0",
    bannerScrim: "pointer-events-none absolute inset-0",
    surfaceLoader:
      "flex min-h-40 w-full items-center justify-center p-8 [&_iconify-icon]:size-7 [&_iconify-icon]:text-[28px]",

    header: "relative min-h-[48px] w-full",
    headerRow: "relative flex w-full items-center gap-2.5",
    headerIcon: "center relative shrink-0",
    headerIconEmpty: "size-12",
    headerBody:
      "relative flex w-full flex-1 items-center justify-between gap-2.5 overflow-hidden",
    headerText:
      "flex h-full min-w-0 flex-1 flex-col justify-center -space-y-0.5",
    headerTitleRow: "flex items-center gap-1.5",
    headerTitle: "text-ui-lg",
    title: "truncate font-semibold",
    titleWrap: "relative overflow-hidden",
    description: "relative min-h-5 w-full overflow-hidden text-ui-md",
    descriptionText:
      "text-ui-foreground-muted data-[multiline=false]:truncate data-[multiline=true]:wrap-break-word data-[multiline=true]:whitespace-normal",

    icon: "dock-picture relative size-12 shrink-0",
    iconMotion: "size-full",
    iconImage: `size-12 shrink-0 overflow-hidden ${INNER} bg-cover bg-center bg-no-repeat`,
    iconGlyph: `center size-12 shrink-0 ${INNER} text-ui-foreground ${WELL}`,
    iconGlyphInner: "center shrink-0",
    iconButton: "size-full cursor-pointer p-0 focus:outline-none select-none",
    iconBadge:
      "center absolute -inset-e-1 -bottom-1 size-6 overflow-hidden rounded-full bg-ui-background text-ui-xs leading-none font-bold tabular-nums text-ui-foreground",
    iconOverlay:
      "center absolute -inset-e-1.5 -bottom-1.5 size-6 overflow-hidden rounded-full data-[interactive=false]:cursor-default data-[interactive=true]:cursor-pointer",
    iconOverlayImage:
      "size-full rounded-full bg-cover bg-center bg-no-repeat ring-1 ring-inset ring-ui-border",
    iconOverlayGlyph: "center text-ui-foreground",

    commandBar: "dock-commands relative flex shrink-0 items-center",
    commandTooltip: "hidden",
    command: `dock-command center relative ${CHROME.size} cursor-pointer rounded-ui-md bg-transparent text-ui-foreground-muted hover:text-ui-foreground active:bg-ui-control-active select-none`,
    commandBadge:
      "center bg-ui-primary absolute -right-0.5 -top-0.5 h-4 min-w-4 px-1 rounded-full text-ui-xs leading-none font-semibold tabular-nums text-ui-primary-foreground",

    statusCard: PANE,
    statusIcon: "bg-ui-control text-ui-foreground",
    statusTitle: "text-ui-foreground",
    statusDescription: "text-ui-foreground-muted",

    surfaceHost: `@container relative w-full ${SWELL_CLIP} ${INNER}`,
    surfaceHostInner: "dock-surface-content w-full",
    surfaceShell: `@container relative flex flex-col ${SWELL_CLIP} ${INNER}`,
    surfaceBody: `@container w-full ${SWELL_CLIP} ${INNER}`,

    controls:
      "dock-controls pointer-events-none absolute inset-x-0 bottom-[calc(100%+12px)] select-none flex items-end justify-center gap-2 px-3",
    controlAction:
      "pointer-events-none flex min-w-0 items-end justify-center rounded-none!",
    controlBack: "dock-back pointer-events-auto order-first shrink-0",
    controlClose:
      "pointer-events-auto shrink-0 sr-only focus-within:not-sr-only",
    controlButton: `${CONTROL_BUTTON} size-ui-md`,
    controlBackIcon: "rtl:rotate-180",
    controlHeaderButton: `pointer-events-auto ${CONTROL_BUTTON} disabled:opacity-50 disabled:pointer-events-none ${CHROME.text} data-[text=true]:w-auto data-[text=true]:px-4 data-[text=true]:text-ui-md data-[text=true]:font-medium data-[text=true]:whitespace-nowrap`,
    controlRadiusSingle: INNER,
    controlRadiusFirst: INNER,
    controlRadiusLast: INNER,
    controlRadiusMiddle: INNER,

    residents:
      "pointer-events-none absolute inset-x-0 bottom-[calc(100%+18px)] flex items-end justify-center gap-2 max-lg:[#dock-card-stack[data-controls-hidden=true]_&]:hidden lg:contents",
    residentSide: [
      "pointer-events-none contents gap-2 lg:absolute lg:flex",
      "lg:data-[side=top]:inset-x-0 lg:data-[side=top]:bottom-[calc(100%+18px)] lg:data-[side=top]:justify-center",
      "lg:data-[side=left]:right-[calc(100%+8px)] lg:data-[side=left]:bottom-0 lg:data-[side=left]:w-max lg:data-[side=left]:max-w-[calc(50vw-var(--split,0px)/2-18.25rem)] lg:data-[side=left]:items-end lg:max-xl:data-[side=left]:flex-col-reverse xl:data-[side=left]:flex-row-reverse",
      "lg:data-[side=right]:bottom-0 lg:data-[side=right]:left-[calc(100%+8px)] lg:data-[side=right]:w-max lg:data-[side=right]:max-w-[calc(50vw-var(--split,0px)/2-18.25rem)] lg:data-[side=right]:items-start lg:max-xl:data-[side=right]:flex-col-reverse xl:data-[side=right]:flex-row",
    ].join(" "),
    resident: `dock-resident center h-12 max-w-full min-w-12 pointer-events-auto cursor-pointer data-dragging:cursor-grabbing data-leaving:filter-[opacity(0.5)] data-target:filter-[opacity(0.6)] data-undo:text-ui-foreground-muted overflow-clip rounded-shell px-3 lg:px-4 text-ui-md font-semibold whitespace-nowrap text-ui-foreground tabular-nums lg:h-18 lg:min-w-18 ${PANE}`,
    residentContent: "block min-w-0 truncate text-center",
    residentTarget: `rounded-shell ${WELL}`,

    hold: "pointer-events-none absolute inset-x-0 bottom-full",
    holdTargets: "absolute inset-x-0 bottom-4 flex justify-center gap-2",
    holdTarget: `${HOLD_PILL} relative h-14 px-5 data-refused:text-ui-foreground-muted`,
    holdTargetLight: `${HOLD_LIGHT} rounded-ui-lg in-data-aimed:opacity-100 in-data-done:opacity-100`,
    holdTargetContent:
      "relative flex items-center gap-2 opacity-70 soft-fade in-data-aimed:opacity-100 in-data-done:opacity-100 in-data-refused:opacity-50",
    holdSeat: `${HOLD_LIGHT} z-20 rounded-shell data-aimed:opacity-100`,
    holdHalo: `dock-resident rounded-shell ${PANE}`,
    holdCarried: "overflow-clip rounded-ui-md shadow-xl select-none",
    holdPicture: "size-full rounded-tile object-cover shadow-xl",
    holdPiece:
      "center size-full flex-col gap-1 overflow-clip rounded-tile bg-ui-background p-1.5 text-center text-ui-xs text-ui-foreground shadow-xl",
    holdSide:
      "absolute bottom-4 flex gap-2 data-[side=left]:left-0 data-[side=right]:right-0",
    holdButton: `${HOLD_PILL} pointer-events-auto h-12 cursor-pointer px-4`,
    holdFan:
      "pointer-events-none absolute inset-x-0 bottom-0 h-32 overflow-clip",
    holdFanItems: "pointer-events-auto absolute bottom-0 left-1/2",
    holdFanItem: "block cursor-grab active:cursor-grabbing",
    holdCount:
      "flex h-9 items-center gap-2 tabular-nums [&>img]:aspect-2/3 [&>img]:w-auto",

    progress:
      "center relative size-7 shrink-0 text-ui-foreground data-[status=failed]:text-ui-danger lg:size-10",
    progressRing: "absolute inset-0 size-full",
    progressTrack: "stroke-current opacity-15",
    progressValue: "stroke-current",
    operation: `flex w-full items-center gap-3 p-4 text-ui-md text-ui-foreground ${INNER} ${WELL}`,
    operationNews: "flex items-center gap-2.5",
    operationText: "min-w-0 truncate",
    operationValue: "ml-auto shrink-0 text-ui-foreground-muted tabular-nums",

    compact: "",
    compactFrame: "",
    compactView: "",
    compactActions: "",
    compactDivider: "",
    compactStatus: "",
    compactStatusIcon: "",
    compactStatusText: "",

    cardShelf: "",
    extensions: "",
    extensionsLeft: "",
    extensionsCenterLayer: "",
    extensionsCenter: "",
    extensionsRight: "",
    extensionPill: "",
    extensionBare: "",

    scrubber:
      "group absolute inset-x-0 top-0 h-3 cursor-pointer touch-none overflow-hidden rounded-t-shell select-none",
    scrubberTrack:
      "absolute inset-x-0 top-0 h-1 w-full origin-top scale-y-[0.625] transform-gpu bg-ui-border-strong",
    scrubberProgress:
      "h-full w-full origin-left bg-ui-foreground-muted group-hover:bg-ui-foreground",
    scrubberTooltip: `pointer-events-none absolute top-3 [transform:translateX(-50%)] rounded-ui-md px-3 py-1.5 text-ui-sm font-medium text-ui-foreground tabular-nums ${PANE}`,

    media: "flex w-full items-center justify-between gap-2 select-none",
    mediaGroup: "flex items-center gap-1.5",
    mediaSpeed: `${MEDIA_BUTTON} px-3.5 text-ui-sm font-medium tabular-nums`,
    mediaSkip: `${MEDIA_BUTTON} w-ui-sm`,
    mediaToggle: `${MEDIA_BUTTON} w-ui-sm`,
    mediaMute:
      "center size-5 cursor-pointer p-0 text-ui-foreground-muted hover:text-ui-foreground",
    mediaVolume: `group flex h-ui-sm items-center gap-1.5 rounded-ui-sm px-3 select-none data-[active=true]:bg-ui-control-hover ${WELL}`,
    mediaVolumeTrack:
      "group/track relative flex h-6 w-16 cursor-pointer touch-none items-center select-none sm:w-20",
    mediaVolumeRail:
      "relative h-1.5 w-full overflow-hidden rounded-full bg-ui-border-strong",
    mediaVolumeFill: "h-full origin-left rounded-full bg-ui-foreground-muted",
    mediaVolumeThumb:
      "pointer-events-none absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ui-primary opacity-0 group-hover/track:opacity-100 data-[active=true]:opacity-100",

    breadcrumbs: `absolute inset-x-0 top-[calc(100%+6px)] flex h-ui-md w-full items-center justify-center rounded-ui-md px-5 text-ui-sm select-none ${PANE}`,
    breadcrumbsNav: "flex items-center gap-1.5 overflow-x-auto",
    breadcrumbsEllipsis: "px-0.5 text-ui-foreground-muted select-none",
    breadcrumbsItem: "flex items-center gap-1.5",
    breadcrumbsCurrent: "max-w-45 truncate font-medium text-ui-foreground",
    breadcrumbsLink:
      "max-w-35 truncate text-ui-foreground-muted hover:text-ui-foreground",
    breadcrumbsSeparator:
      "center shrink-0 text-ui-foreground-muted rtl:rotate-180",

    loading: "flex min-h-[48px] w-full items-center gap-2.5",
    loadingIcon: `${SKELETON} size-12 shrink-0 ${INNER}`,
    loadingText: "flex min-w-0 flex-1 flex-col justify-center gap-1.5",
    loadingTitle: `${SKELETON} h-3.5 w-36 max-w-[60%] rounded-full`,
    loadingDescription: `${SKELETON} h-3 w-56 max-w-[85%] rounded-full`,
    loadingAction: `${SKELETON} h-ui-md w-full ${INNER}`,

    action: `dock-action center h-ui-md w-full ${INNER} gap-2 px-4 text-ui-md font-medium select-none`,
    actionActive:
      "bg-ui-primary text-ui-primary-foreground hover:bg-ui-primary-hover hover:text-ui-primary-foreground",
    actionFill:
      "min-w-0 flex-1 justify-center whitespace-nowrap max-sm:flex-auto max-sm:px-3",
    actionLabel: "truncate",
    actionMuted: WELL_CONTROL,
    actionRow: "flex w-full items-center gap-2.5",
    actionStack: "flex flex-col gap-2.5",
    actionSurface: WELL_CONTROL,
  },
  styles: {
    stack: {
      zIndex: Z_INDEX.DOCK,
      maxWidth: "calc(100vw - var(--split, 0px))",
      contain: "layout",
      borderRadius: RADIUS.shell,
    },
    backdrop: { zIndex: Z_INDEX.DOCK_BACKDROP },
    cardFooter: { zIndex: Z_INDEX.DOCK_CARD_CONTENT },
    bannerRoot: { zIndex: Z_INDEX.DOCK_CARD_BACKGROUND },
    iconBadge: { zIndex: Z_INDEX.DOCK_CARD_BADGE },
    iconOverlay: { zIndex: Z_INDEX.DOCK_CARD_BADGE },
    scrubber: { zIndex: Z_INDEX.DOCK_CARD_MEDIA },
    controls: { zIndex: Z_INDEX.DOCK_SURFACE_POPOVER },
    controlButton: { zIndex: Z_INDEX.DOCK_SURFACE_CONTROL },
    controlHeaderButton: { zIndex: Z_INDEX.DOCK_SURFACE_CONTROL },
    breadcrumbs: { zIndex: Z_INDEX.DOCK_BREADCRUMBS },
    holdCarried: { zIndex: Z_INDEX.NOTIFICATION },
  },
  motion: dockMotion,
});
