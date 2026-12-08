import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal-page";
import { termsSectionsFor } from "@/content/legal";
import { domainRegistrationAutomated } from "@/lib/domains/automated";

// E54: the domain text follows whether BrotaSites registers domains now, like the FAQ.
const termsSections = termsSectionsFor(domainRegistrationAutomated());

export const metadata: Metadata = {
  title: "Termos de uso",
  description: "As regras para usar o BrotaSites, em linguagem simples.",
  alternates: { canonical: "/termos" },
};

export default function TermsPage() {
  return <LegalPage eyebrow="Termos" title="Termos de uso" sections={termsSections} />;
}
