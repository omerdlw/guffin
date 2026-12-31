import type { Choreography } from "@/motion/choreography/choreo";
import { EASE_LIGHT, exit, spring } from "@/motion/choreography/pace";
import { defineStage } from "@/motion/choreography/stage";
import { DETAIL_PARTS, DETAIL_SECTIONS } from "@/features/detail/theme";

const PARTS = [...DETAIL_PARTS, "season"] as const;

type FeaturePart = (typeof PARTS)[number];
type FeatureMotion = Choreography<FeaturePart>;

const FEATURE_MOTION: FeatureMotion = {
  parts: {
    person: {
      follow: { of: ["flex-grow"], ...spring("smooth") },
      slots: {
        picture: { follow: { of: ["scale"], ...spring("smooth") } },
        shade: { follow: { of: ["opacity"], ...spring("smooth") } },
        caption: {
          follow: { of: ["translate"], ...spring("touch") },
          hover: { y: 0, ...spring("smooth"), delay: 0.12 },
        },
        spine: {
          follow: { of: ["translate"], ...spring("smooth"), delay: 0.12 },
          hover: { y: "-100%", ...spring("touch") },
        },
        folder: {
          follow: {
            of: ["width", "height", "translate", "visibility"],
            ...spring("smooth"),
          },
        },
        leaf: {
          hover: {
            opacity: 1,
            y: 0,
            scale: 1,
            ...spring("smooth"),
            delay: 0.12,
          },
          rest: { ...exit("snappy") },
        },
      },
    },
    cameo: {
      hover: { y: -2, ...spring("touch") },
      rest: { ...spring("touch") },
    },
    backdrop: {
      scroll: { to: { y: "13%" }, range: ["0px", "100vh"] },
      slots: {
        screen: {
          origin: "center 38%",
          enter: {
            on: "ready",
            from: { opacity: 0 },
            duration: 1.618,
            ease: EASE_LIGHT,
          },
          scroll: { to: { scale: 1.055 }, range: ["0px", "100vh"] },
        },
      },
    },
  },
};

const FEATURE = defineStage({
  scope: "feature",
  handoff: "projector",
  motion: FEATURE_MOTION,
  parts: PARTS,
  sections: DETAIL_SECTIONS,
});

const SERIAL = defineStage({
  scope: "serial",
  handoff: "projector",
  motion: FEATURE_MOTION,
  parts: PARTS,
  sections: DETAIL_SECTIONS,
});

export const FeatureStageRoot = FEATURE.StageRoot;
export const SerialStageRoot = SERIAL.StageRoot;
