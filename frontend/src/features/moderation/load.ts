import { present } from "@/lib/errors";
import { getModeration } from "./queries";

export async function loadModeration() {
  return {
    head: { robots: "noindex", title: "Moderation" },
    moderation: present(await getModeration()),
  };
}
