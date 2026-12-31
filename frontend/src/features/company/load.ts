import { SITE } from "@guffin/shared/lib/site";
import { type CompanyDetails, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { dataOf } from "@/lib/errors";
import { shareHead } from "@/lib/head";
import { getLogoInk } from "@/server/services";
import { getCompany, getNetwork, readCompanyShelves } from "./queries";

async function loadStudio(
  id: number,
  label: string,
  found: ReturnType<typeof getCompany>,
  shelves: ReturnType<typeof readCompanyShelves>,
  describe: (company: CompanyDetails) => string,
) {
  const [result, opening] = await Promise.all([found, shelves]);
  const company = dataOf(result, `${label} ${id}`);
  return {
    company,
    head: shareHead({
      description: describe(company),
      image: tmdbImageUrl("logo", company.logoPath, "w500"),
      title: company.name,
    }),
    ink: await getLogoInk(company.logoPath),
    opening,
  };
}

export const loadCompany = (id: number) =>
  loadStudio(
    id,
    "Company",
    getCompany(id),
    readCompanyShelves(id),
    (company) =>
      company.description ?? `Films from ${company.name} on ${SITE.name}`,
  );

export async function loadNetwork(id: number) {
  const studio = await loadStudio(
    id,
    "Network",
    getNetwork(id),
    readCompanyShelves(id, "network"),
    (company) => `Series from ${company.name} on ${SITE.name}`,
  );
  return { ...studio, kind: "network" as const };
}
