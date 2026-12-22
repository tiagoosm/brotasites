"use client";

import {
  contentAnswersSchema,
  type FormDraft,
  offerMissing,
  sectionsOf,
} from "@brotasites/schema/v1.2";
import { useForm12 } from "@/lib/form-store";
import { discardAsset, uploadsPending } from "./asset-upload";
import { Confirm, ItemList, SectionCard, TextField } from "./fields";
import { ItemPhoto } from "./item-photo";
import { AboutCard, cleanPageContent, PageContentCards, type SetContent } from "./page-content";
import { PhotosCard } from "./photos-card";
import { LockedNote, StepForm } from "./step-form";

// Step 4: what the business offers, in the client's words. Prices and facts go to the site as
// typed; the AI only tidies the text. Blank rows are ignored. Photos need the consent of the
// people in them, and of a guardian when a minor appears.

type Content = NonNullable<FormDraft["content"]>;
type Service = NonNullable<Content["services"]>[number];
type Highlight = NonNullable<Content["highlights"]>[number];
type Question = NonNullable<Content["faq"]>[number];
type Testimonial = Partial<NonNullable<Content["testimonials"]>[number]>;

const OFFER_NOTE =
  "Informe pelo menos um serviço ou item, ou conte mais na descrição do passo 1 (60 letras ou mais).";
const filled = (...values: (string | undefined)[]) => values.some((value) => value?.trim());

/** The answers without blank rows, as the step checks them. */
export function cleanContent(content: Content, draft: FormDraft) {
  return {
    services: (content.services ?? []).filter(
      (s) => filled(s.name, s.description, s.price) || s.photo,
    ),
    highlights: (content.highlights ?? []).filter((h) => filled(h.title, h.text)),
    faq: (content.faq ?? []).filter((q) => filled(q.question, q.answer)),
    testimonials: (content.testimonials ?? []).filter((t) => filled(t.name, t.text, t.context)),
    photos: (content.photos ?? []).filter(Boolean),
    ...cleanPageContent(content, draft),
  };
}

/** What is wrong with the content answers, or null: the step and the site page ask the same. */
export function contentProblem(draft: FormDraft): string | null {
  if (uploadsPending()) return "Espere a foto terminar de enviar.";
  const parsed = contentAnswersSchema.safeParse(cleanContent(draft.content ?? {}, draft));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? "Confira as respostas.";
  return offerMissing(draft) ? OFFER_NOTE : null;
}

export function useContent() {
  const { draft, updateDraft } = useForm12();
  const set: SetContent = (patch) =>
    updateDraft((d) => ({
      ...d,
      content: { ...d.content, ...(typeof patch === "function" ? patch(d.content ?? {}) : patch) },
    }));
  return { draft, set };
}

export function ContentStep() {
  const { draft, set } = useContent();
  return (
    <StepForm step="conteudo" validate={() => contentProblem(draft)}>
      {offerMissing(draft) && <LockedNote>{OFFER_NOTE}</LockedNote>}
      <ItemCards />
      <AboutCard draft={draft} set={set} />
      <PhotosCard />
    </StepForm>
  );
}

/** Everything the site lists: services, products, people, questions, testimonials. */
export function ItemCards() {
  const { draft, set } = useContent();
  const content = draft.content ?? {};
  const on = new Set(sectionsOf(draft));
  const rows = <T,>(items: T[] | undefined, empty: T) =>
    items && items.length > 0 ? items : [empty];

  return (
    <>
      {on.has("servicos") && (
        <SectionCard
          name="Serviços ou produtos"
          optional={!offerMissing({ ...draft, content: { ...content, services: [] } })}
          note="Até 9. O preço vai para o site do jeito que você escrever."
        >
          <ItemList<Service>
            items={rows(content.services, { name: "" })}
            max={9}
            itemName="Serviço"
            addLabel="Adicionar serviço"
            newItem={() => ({ name: "" })}
            onChange={(services) => set({ services })}
            onRemove={(item) => discardAsset(item.photo?.assetId)}
            renderItem={(item, update, index) => (
              <>
                <TextField
                  label="Nome"
                  value={item.name}
                  maxLength={50}
                  placeholder={index === 0 ? "Ex.: Pão de fermentação natural" : undefined}
                  onChange={(name) => update({ name })}
                />
                <TextField
                  label="Descrição"
                  optional
                  value={item.description}
                  maxLength={200}
                  onChange={(description) => update({ description })}
                />
                <TextField
                  label="Preço"
                  optional
                  value={item.price}
                  maxLength={30}
                  placeholder="Ex.: R$ 12,90 ou a partir de R$ 50"
                  onChange={(price) => update({ price })}
                />
                <ItemPhoto photo={item.photo} onChange={(photo) => update({ photo })} />
              </>
            )}
          />
        </SectionCard>
      )}

      {on.has("diferenciais") && (
        <SectionCard
          name="Diferenciais"
          optional
          note="Até 8, curtos. A seção aparece com pelo menos 3."
        >
          <ItemList<Highlight>
            items={rows(content.highlights, { title: "" })}
            max={8}
            itemName="Diferencial"
            addLabel="Adicionar diferencial"
            newItem={() => ({ title: "" })}
            onChange={(highlights) => set({ highlights })}
            renderItem={(item, update, index) => (
              <>
                <TextField
                  label="Título"
                  value={item.title}
                  maxLength={60}
                  placeholder={index === 0 ? "Ex.: Entrega no bairro" : undefined}
                  onChange={(title) => update({ title })}
                />
                <TextField
                  label="Detalhe"
                  optional
                  value={item.text}
                  maxLength={200}
                  onChange={(text) => update({ text })}
                />
              </>
            )}
          />
        </SectionCard>
      )}

      {on.has("faq") && (
        <SectionCard name="Perguntas frequentes" optional note="Até 10.">
          <ItemList<Question>
            items={rows(content.faq, { question: "", answer: "" })}
            max={10}
            itemName="Pergunta"
            addLabel="Adicionar pergunta"
            newItem={() => ({ question: "", answer: "" })}
            onChange={(faq) => set({ faq })}
            renderItem={(item, update) => (
              <>
                <TextField
                  label="Pergunta"
                  value={item.question}
                  maxLength={120}
                  onChange={(question) => update({ question })}
                />
                <TextField
                  label="Resposta"
                  multiline
                  value={item.answer}
                  maxLength={400}
                  onChange={(answer) => update({ answer })}
                />
              </>
            )}
          />
        </SectionCard>
      )}

      {on.has("depoimentos") && draft.business?.category !== "psicologia" && (
        <SectionCard
          name="Depoimentos"
          optional
          note="Só reais e autorizados. Nunca inventamos depoimentos."
        >
          <ItemList<Testimonial>
            items={rows(content.testimonials as Testimonial[] | undefined, { name: "", text: "" })}
            max={6}
            itemName="Depoimento"
            addLabel="Adicionar depoimento"
            newItem={() => ({ name: "", text: "" })}
            onChange={(testimonials) =>
              set({ testimonials: testimonials as Content["testimonials"] })
            }
            renderItem={(item, update) => (
              <>
                <TextField
                  label="Nome do cliente"
                  value={item.name}
                  maxLength={60}
                  onChange={(name) => update({ name })}
                />
                <TextField
                  label="Quem é"
                  optional
                  value={item.context}
                  maxLength={60}
                  placeholder="Ex.: cliente desde 2019"
                  onChange={(context) => update({ context })}
                />
                <TextField
                  label="Depoimento"
                  multiline
                  value={item.text}
                  maxLength={300}
                  onChange={(text) => update({ text })}
                />
                <Confirm
                  checked={item.authorized === true}
                  onChange={(authorized) => update({ authorized: authorized ? true : undefined })}
                >
                  Essa pessoa autorizou o uso do depoimento e do nome no site.
                </Confirm>
              </>
            )}
          />
        </SectionCard>
      )}

      <PageContentCards draft={draft} set={set} />
    </>
  );
}
