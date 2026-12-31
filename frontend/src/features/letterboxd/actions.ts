import type { actions as remote } from "@guffin/backend/features/letterboxd";
import { actions } from "@/lib/actions";

export const { importLetterboxdAction } = actions<typeof remote>("letterboxd");
