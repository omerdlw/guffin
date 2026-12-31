import { backdrop, premiere } from "@/motion/choreography/pace";
import { defineStage } from "@/motion/choreography/stage";

export const DETAIL_PARTS = [
  "backdrop",
  "masthead",
  "kicker",
  "title",
  "logo",
  "meta",
  "score",
  "rule",
  "tagline",
  "overview",
  "action",
  "row",
  "label",
  "value",
  "episode",
  "airing",
  "prose",
  "header",
  "person",
  "cameo",
  "credit",
  "panel",
  "still",
  "control",
  "review",
  "star",
  "meter",
  "tile",
  "stamp",
] as const;

export const DETAIL_SECTIONS = [
  "shelf",
  "cast",
  "slides",
  "row",
  "digest",
  "board",
  "reviews",
  "wall",
  "tiles",
] as const;

const DETAIL = defineStage({
  scope: "detail",
  motion: {
    parts: {
      backdrop: backdrop(premiere()),
    },
  },
  parts: DETAIL_PARTS,
  sections: DETAIL_SECTIONS,
});

export const DetailStageRoot = DETAIL.StageRoot;
export const DetailPart = DETAIL.Part;
export const detailPart = DETAIL.usePart;
export const DetailSection = DETAIL.Section;
export const DetailText = DETAIL.Text;
export const DetailHeader = DETAIL.Header;
export const DetailBloom = DETAIL.Bloom;
export const DetailExpose = DETAIL.Expose;
export const DetailCount = DETAIL.Count;
export const DetailSwap = DETAIL.Swap;
export const DetailWallStage = DETAIL.WallStage;
