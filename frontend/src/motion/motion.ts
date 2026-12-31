import type { Moves } from "@/motion/choreography/choreo";
import { spring } from "@/motion/choreography/pace";

const TOUCH = spring("touch");
const SMOOTH = spring("smooth");

export const PICTURE = ["backdrop", "iris"] as const;

export const HAND: Moves = {
  press: { ...TOUCH, scale: 0.97 },
  rest: SMOOTH,
  slots: {
    image: {
      hover: { ...SMOOTH, scale: 1.04 },
      rest: SMOOTH,
    },
  },
};
