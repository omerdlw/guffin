import { Children, isValidElement, type JSX, type ReactNode } from "react";
import { Part } from "@/motion/choreography/stage";

export const POSTER_GRID = "grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6";

export const POSTER_GRID_SIZES =
  "(min-width: 1024px) 176px, (min-width: 640px) 22vw, 30vw";

export function PosterGrid({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}): JSX.Element {
  return (
    <ul aria-label={label} className={`grid w-full ${POSTER_GRID}`}>
      {Children.toArray(children).map((child, index) => (
        <Part
          as="li"
          className="min-w-0 list-none"
          index={index}
          key={isValidElement(child) ? child.key : index}
          name="tile"
        >
          {child}
        </Part>
      ))}
    </ul>
  );
}
