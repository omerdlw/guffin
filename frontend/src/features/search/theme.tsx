import type { ReactNode } from "react";
import { spring } from "@/motion/choreography/pace";
import { defineStage } from "@/motion/choreography/stage";
import { cn } from "@/design/tokens";

const SEARCH = defineStage({
  scope: "search",
  motion: {
    parts: {
      row: {
        press: { scale: 0.98, ...spring("touch") },
        rest: { ...spring("touch") },
        slots: {
          thumb: { follow: { of: ["scale"], ...spring("touch") } },
        },
      },
      results: {
        follow: { of: ["opacity"], ...spring("touch") },
      },
    },
  },
  parts: ["tabs", "row", "tile", "results", "footer", "note"],
  sections: ["rows"],
});

const SearchRoot = SEARCH.SurfaceRoot;
export const SearchPart = SEARCH.Part;
export const SearchSwap = SEARCH.Swap;
export const useSearchPart = SEARCH.usePart;
export const SearchStyle = SEARCH.Style;

export function SearchStage({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <SearchRoot>
      <div className={cn("w-full", className)}>{children}</div>
    </SearchRoot>
  );
}
