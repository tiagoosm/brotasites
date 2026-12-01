import type { Metadata } from "next";
import Link from "next/link";
import { FaqAccordion } from "@/components/site/faq-accordion";
import { CREATE_HREF } from "@/components/site/nav";
import { ReadingPage, ReadingSection } from "@/components/site/reading-page";
import { CONTACT_EMAIL, PENDING } from "@/content/contact";
import { faqGroupsFor } from "@/content/faq";
import { domainRegistrationAutomated } from "@/lib/domains/automated";

// E51: the address answer follows whether BrotaSites registers domains now (read when built).
const faqGroups = faqGroupsFor(domainRegistrationAutomated());

export const metadata: Metadata = {
  title: "Ajuda",
  description:
    "Como criar o seu site no BrotaSites: os 5 passos, fotos, dados, preço e publicação.",
  alternates: { canonical: "/ajuda" },
};

// FAQPage structured data, so search results can show the answers.
const structuredData = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqGroups.flatMap((group) =>
    group.items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  ),
};

export default function HelpPage() {
  return (
    <ReadingPage
      eyebrow="Ajuda"
      title="Dúvidas sobre o BrotaSites"
      intro={
        <p>
          Respostas rápidas. Prefere testar?{" "}
          <Link
            href={CREATE_HREF}
            prefetch={false}
            className="touch-target font-semibold text-leaf-deep underline-offset-4 hover:underline"
          >
            Comece a criar
          </Link>
          : é grátis.
        </p>
      }
      toc={[
        ...faqGroups.map((group) => ({ id: group.slug, label: group.title })),
        { id: "contato", label: "Fale com a gente" },
      ]}
    >
      <script
        type="application/ld+json"
        // Static content defined in this repository.
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD needs raw JSON
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {faqGroups.map((group) => (
        <ReadingSection key={group.slug} id={group.slug} title={group.title}>
          <FaqAccordion items={group.items} />
        </ReadingSection>
      ))}
      <ReadingSection id="contato" title="Fale com a gente">
        <p className="text-ink-soft">
          {CONTACT_EMAIL ? (
            <>
              Não achou a resposta? Escreva para{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="touch-target font-semibold text-leaf-deep underline-offset-4 hover:underline"
              >
                {CONTACT_EMAIL}
              </a>
              .
            </>
          ) : (
            <>Não achou a resposta? Canal de contato {PENDING}.</>
          )}
        </p>
      </ReadingSection>
    </ReadingPage>
  );
}
