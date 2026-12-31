import type { reads as remote } from "@guffin/backend/features/person";
import { reads } from "@/server/backend.server";

export const { getPeopleKnownFor, getPersonDetails } =
  reads<typeof remote>("person");
