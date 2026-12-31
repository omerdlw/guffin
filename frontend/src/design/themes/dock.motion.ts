import type {
  DockMotion,
  DockResidentSide,
  DockSceneMotion,
} from "@omerdlw/core/dock";
import {
  at,
  away,
  cover as baseCover,
  EASE_EXIT,
  here,
  leave as baseLeave,
  light,
  settle,
  SPRINGS,
  TRAVEL,
  tween,
} from "@/design/tokens/motion";
import type { Bezier } from "@/motion/choreography/choreo";
import { EASE_LIGHT, type SpringName } from "@/motion/choreography/pace";
import { feel } from "@/motion/core/math";

const DOCK_WIDTH = 520;

const DOCK_PADDING = 12;

const PACE = 1.3;
const paced = (seconds: number) => Math.round(seconds * PACE * 1000) / 1000;

const spring = (name: SpringName, delay = 0) =>
  settle(paced(SPRINGS[name].duration), SPRINGS[name].bounce, delay);
const size = (name: SpringName, delay = 0) =>
  settle(paced(SPRINGS[name].duration), 0, delay);
const leave = (name: SpringName) => {
  const { duration } = baseLeave(name);
  return tween(paced(duration), EASE_EXIT);
};
const cover = (delay = 0) => {
  const { duration, ease } = baseCover(delay);
  return tween(paced(duration), ease, delay);
};

const SLIDE = spring("smooth");
const FAN = spring("smooth");
const NUDGE = size("snappy");

const SOFT_OUT: Bezier = [0.4, 0, 0.2, 1];
const soft = (seconds: number, delay = 0) =>
  tween(paced(seconds), EASE_LIGHT, delay);
const softOut = (seconds: number) => tween(paced(seconds), SOFT_OUT);

const DECK_TIME = paced(0.64);

let isDeckAway = true;

export function landDeck(): () => void {
  isDeckAway = false;
  return () => {
    isDeckAway = true;
  };
}

const DECK = {
  ...tween(DECK_TIME, EASE_LIGHT),
  get duration() {
    return isDeckAway ? 0 : DECK_TIME;
  },
};

const SOFT_IN = soft(0.36);
const SOFT_AWAY = softOut(0.24);

const fade = (enter = SOFT_IN) => ({
  hidden: { opacity: 0 },
  visible: { opacity: 1, timing: enter },
  exit: { opacity: 0, timing: SOFT_AWAY },
});

const rise = (travel: number) => ({
  hidden: away(travel),
  visible: {
    ...here(),
    timing: apart(soft(0.42), SOFT_IN),
  },
  exit: { ...away(0), timing: SOFT_AWAY },
});

const RESIDENT_TRAVEL = {
  left: [24, 0],
  right: [-24, 0],
  top: [0, 24],
} as const;
const RESIDENT_SCALE = 0.92;
const RESIDENT_DELAY = paced(0.2);
const RESIDENT_SWAP_DELAY = paced(0.16);
const DROP = settle(paced(0.6), 0.24, RESIDENT_DELAY);
const MELT: Bezier = [0.5, 0, 0.3, 1];

const HOLD_HOME = settle(0.42, 0.18);
const HOLD_DIVE = { x: 0, y: 24, scale: RESIDENT_SCALE };

/** Movement on one timing, the fade on another. */
const apart = <Move extends object, Fade extends object>(
  move: Move,
  fade: Fade,
) => ({
  ...fade,
  properties: { x: move, y: move, scale: move, opacity: fade },
});
const HOLD: NonNullable<DockSceneMotion["hold"]> = {
  aimed: { height: 84, width: 56 },
  carried: { height: 138, width: 92 },
  drop: settle(0.3),
  fan: { lift: 34, spread: 50, step: 26, transition: HOLD_HOME, turn: 7 },
  halo: { far: 230, margin: 14, near: 90 },
  hand: { height: 90, width: 60 },
  home: HOLD_HOME,
  pick: settle(0.28, 0.3),
  target: {
    hidden: { opacity: 0, ...HOLD_DIVE },
    visible: {
      opacity: 1,
      ...at(),
      timing: apart(settle(0.4), tween(0.24, SOFT_OUT)),
    },
    exit: {
      opacity: 0,
      ...HOLD_DIVE,
      timing: apart(tween(0.28, MELT), tween(0.2, SOFT_OUT)),
    },
  },
};
const dive = (side: DockResidentSide, share: 0 | 1, scale: number) => {
  const [x, y] = RESIDENT_TRAVEL[side];
  return { x: x * share, y: y * share, scale };
};

const SCENE_SWAP = paced(0.08);
const CONTROLS = "--dock-controls";
const SCENE_AWAY = {
  [CONTROLS]: 0,
  opacity: 0,
  ...at(),
  timing: softOut(0.14),
};

const DOCK_SCENE: DockSceneMotion = {
  shell: DECK,
  card: FAN,
  layer: {
    enter: { [CONTROLS]: 0, opacity: 0, ...at(TRAVEL.nudge) },
    visible: {
      [CONTROLS]: 1,
      opacity: 1,
      ...at(),
      timing: {
        ...soft(0.3, SCENE_SWAP),
        properties: {
          x: soft(0.4, SCENE_SWAP),
          y: soft(0.4, SCENE_SWAP),
          scale: soft(0.4, SCENE_SWAP),
        },
      },
    },
    hidden: SCENE_AWAY,
    exit: SCENE_AWAY,
  },
  resident: {
    hidden: (side: DockResidentSide) => ({
      opacity: 0,
      ...dive(side, 1, RESIDENT_SCALE),
    }),
    visible: (side: DockResidentSide) => ({
      opacity: 1,
      ...dive(side, 0, 1),
      timing: apart(DROP, soft(0.3, RESIDENT_DELAY)),
    }),
    exit: (side: DockResidentSide) => ({
      opacity: 0,
      ...dive(side, 1, RESIDENT_SCALE),
      timing: apart(tween(paced(0.42), MELT), softOut(0.3)),
    }),
    flung: (side: DockResidentSide) => ({
      opacity: 0,
      ...dive(side, 0, 0),
      timing: softOut(0.36),
    }),
  },
  hold: HOLD,
  progress: soft(0.5),
  residentContent: {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,

      timing: soft(0.4, RESIDENT_SWAP_DELAY),
    },
    exit: { opacity: 0, timing: softOut(0.24) },
  },
};

export const dockMotion: DockMotion = {
  scene: DOCK_SCENE,
  transitions: {
    stack: NUDGE,
    expand: SLIDE,
    layout: NUDGE,
    cardExpanded: FAN,
    fade: light(),
    text: SOFT_IN,
    headerSwap: SOFT_IN,
    actionDismiss: SOFT_AWAY,
    icon: spring("snappy"),
    badge: spring("snappy"),
    hud: SOFT_IN,
    press: spring("touch"),
    scrubberTooltip: spring("touch"),
    scrubberFollow: feel({ duration: 0.266, bounce: 0 }),
    mediaVolume: spring("touch"),
  },
  variants: {
    fade: fade(),
    textCrossfade: fade(),
    description: (opacity = 0.7) => ({
      hidden: { opacity: 0 },
      visible: { opacity, timing: SOFT_IN },
      exit: { opacity: 0, timing: SOFT_AWAY },
    }),
    headerSwap: fade(),
    actionDismiss: {
      hidden: away(0),
      visible: here(),
      exit: { ...away(0), timing: SOFT_AWAY },
    },
    commandBar: {
      hidden: away(0, 0.9),
      visible: { ...here(), timing: spring("snappy") },
      exit: {
        ...away(0, 0.9),
        timing: leave("touch"),
      },
    },
    icon: {
      hidden: away(0, 0.84),
      visible: { ...here(), timing: spring("snappy") },
      exit: { ...away(0, 1.12), timing: leave("touch") },
    },
    badge: {
      hidden: away(0, 0.5),
      visible: {
        ...here(),
        timing: apart(spring("snappy"), cover()),
      },
      exit: { ...away(0, 0.7), timing: leave("touch") },
    },
    hud: fade(),
    scrubberTooltip: {
      hidden: away(0, 0.94),
      visible: { ...here(), timing: spring("touch") },
      exit: { ...away(0, 0.94), timing: leave("touch") },
    },
    breadcrumbs: rise(TRAVEL.hair),
    compact: rise(TRAVEL.hair),
    backdrop: {
      hidden: { opacity: 0 },
      visible: { opacity: 1, timing: light() },
      exit: { opacity: 0, timing: softOut(0.32) },
    },
    press: { idle: {}, hover: {}, tap: {} },
    mediaVolumeThumb: {
      idle: { scale: 1, timing: spring("touch") },
      dragging: { scale: 1.3, timing: spring("touch") },
    },
  },
  deck: {
    heightVar: false,
    stacking: {
      collapsed: {
        offsetY: -10,
        scale: 0.88,
        opacityStep: 0.2,
        opacityMin: 0.1,
      },
      expanded: { offsetY: -(48 + DOCK_PADDING * 2 + 4) },
      shelf: { offsetY: 0, scale: 1 },
      visible: { stack: 3, extensions: 2, status: 1 },
    },
    breadcrumbOffset: -44,
    fullscreenOpacity: 0,
    origin: "50% 100%",
    width: DOCK_WIDTH,
    padding: DOCK_PADDING,
  },
  opacity: { banner: 0.95, description: 0.7 },
  drag: {
    elastic: { top: 0.05, bottom: 0.5 },
    range: [0, 180],
    opacity: [1, 0.55],
    scale: [1, 0.94],
    dismiss: { offset: 65, velocity: 400 },
  },
  skeleton: "",
  timings: {
    expandStagger: 0,
    expandStaggerCap: 0,
    staggerExponent: 1,
    pendingSkeleton: paced(1),
  },
};
