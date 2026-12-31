import {
  compileRecipe,
  createCn,
  type Recipe,
  type RecipeDef,
  type VariantMap,
} from "@omerdlw/core/recipes";
import { SIZES } from "@omerdlw/ui-sdk/system";
import { TYPE_STEPS } from "@/design/tokens/type";

export type { RecipeProps } from "@omerdlw/core/recipes";

const steps = SIZES.map((size) => `ui-${size}`);

export const cn = createCn({
  theme: {
    leading: ["crop"],
    radius: [...steps, "hair", "mark", "row", "shell", "tile"],
    spacing: steps,
    tracking: ["label"],
  },
  classGroups: {
    "font-size": [...steps, ...TYPE_STEPS].map((step) => `text-${step}`),
  },
});

export function recipe<const V extends VariantMap = Record<never, never>>(
  def: RecipeDef<V>,
): Recipe<V> {
  return compileRecipe<V>(def as RecipeDef, cn);
}
