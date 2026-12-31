import type { ReactNode } from "react";
import type { Choreography } from "@/motion/choreography/choreo";
import { backdrop, premiere } from "@/motion/choreography/pace";
import { defineStage } from "@/motion/choreography/stage";

const PARTS = [
  "backdrop",
  "portrait",
  "name",
  "header",
  "prose",
  "fact",
  "tile",
  "slide",
  "print",
] as const;

const SECTIONS = [
  "biography",
  "ages",
  "films",
  "tiles",
  "series",
  "sheet",
] as const;

type PersonPartName = (typeof PARTS)[number];

const PERSON_MOTION: Choreography<PersonPartName> = {
  parts: {
    backdrop: backdrop(premiere()),
  },
};

const PERSON = defineStage({
  scope: "person",
  motion: PERSON_MOTION,
  parts: PARTS,
  sections: SECTIONS,
});

export const PersonPart = PERSON.Part;
export const PersonSection = PERSON.Section;
export const PersonSwap = PERSON.Swap;

export function PersonStage({ children }: { children: ReactNode }) {
  return <PERSON.StageRoot lightLinger={0}>{children}</PERSON.StageRoot>;
}
