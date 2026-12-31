import { backdrop, premiere } from "@/motion/choreography/pace";
import { defineStage } from "@/motion/choreography/stage";

const PARTS = [
  "backdrop",
  "avatar",
  "name",
  "line",
  "bio",
  "section",
  "review",
  "star",
  "list",
  "tile",
  "header",
  "filters",
  "favorite",
  "stat",
  "week",
  "row",
  "calendar",
  "spread",
  "tabs",
  "entry",
  "heading",
  "bar",
  "slide",
] as const;

const SECTIONS = [
  "activity",
  "favorites",
  "recent",
  "watchlist",
  "reviews",
  "lists",
  "diary",
  "watched",
  "likes",
  "series",
  "comments",
  "list",
  "ratings",
] as const;

const ACCOUNT = defineStage({
  scope: "account",
  motion: {
    parts: {
      backdrop: backdrop(premiere()),
    },
  },
  parts: PARTS,
  sections: SECTIONS,
});

export const AccountStage = ACCOUNT.StageRoot;
export const AccountPart = ACCOUNT.Part;
export const AccountText = ACCOUNT.Text;
