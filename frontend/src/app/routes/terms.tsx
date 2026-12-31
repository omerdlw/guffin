import type { JSX } from "react";
import { TERMS } from "@/features/legal/documents";
import { LegalPage } from "@/features/legal/view";
import { Head } from "@/lib/head";

export default function TermsRoute(): JSX.Element {
  return (
    <>
      <Head
        canonical={TERMS.path}
        description={TERMS.description}
        title={TERMS.title}
      />
      <LegalPage document={TERMS} />
    </>
  );
}
