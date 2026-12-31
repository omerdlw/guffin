import type { JSX } from "react";
import { PRIVACY } from "@/features/legal/documents";
import { LegalPage } from "@/features/legal/view";
import { Head } from "@/lib/head";

export default function PrivacyRoute(): JSX.Element {
  return (
    <>
      <Head
        canonical={PRIVACY.path}
        description={PRIVACY.description}
        title={PRIVACY.title}
      />
      <LegalPage document={PRIVACY} />
    </>
  );
}
