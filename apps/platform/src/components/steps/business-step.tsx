"use client";

import { brazilianStates } from "@brotasites/schema";
import {
  blockedTopic,
  businessAnswersSchema,
  categoryNotOpen,
  type FormDraft,
  offerMissing,
  storyHints,
  storyQuestions,
  withCategory,
} from "@brotasites/schema/v1.2";
import { useEffect, useId, useState } from "react";
import { useForm12 } from "@/lib/form-store";
import { yearProblem, yearText, yearValue } from "@/lib/year-input";
import { CategorySearch } from "./category-search";
import { DescriptionCoach } from "./description-coach";
import { SectionCard, TextField } from "./fields";
import { StepForm } from "./step-form";

// Step 1: the business (docs/form-flow.md). The optional questions make the site specific: the
// AI only writes from facts the client gives.

type Business = NonNullable<FormDraft["business"]>;

export function BusinessStep() {
  const { siteId, draft, updateDraft } = useForm12();
  const business = draft.business ?? {};
  const blocked = blockedTopicOf(draft);
  const notOpen = categoryNotOpen(business.category);
  const year = useYearField();

  return (
    <StepForm
      step="negocio"
      validate={() => {
        if (blocked) return `Não atendemos negócios de ${blocked}.`;
        if (notOpen) return notOpen;
        const yearIssue = year.check();
        if (yearIssue) return yearIssue;
        const parsed = businessAnswersSchema.safeParse({
          ...business,
          name: business.name ?? "",
          city: business.city ?? "",
          description: business.description ?? "",
        });
        return parsed.success ? null : (parsed.error.issues[0]?.message ?? "Confira as respostas.");
      }}
    >
      <SectionCard name="O básico">
        <NameField />
        <CategorySearch
          siteId={siteId}
          value={business.category}
          label={business.categoryLabel}
          onChange={(category, categoryLabel) =>
            updateDraft((d) => withCategory(d, category, categoryLabel))
          }
        />
        {notOpen && (
          <p role="status" className="text-sm font-semibold text-destructive">
            {notOpen}
          </p>
        )}
        <PlaceFields />
        <DescriptionField />
        {year.field}
      </SectionCard>

      <StoryCard />

      <BlockedNote topic={blocked} />
    </StepForm>
  );
}

function useBusiness() {
  const { draft, updateDraft } = useForm12();
  const business = draft.business ?? {};
  const set = (patch: Partial<Business>) =>
    updateDraft((d) => ({ ...d, business: { ...d.business, ...patch } }));
  return { draft, business, set };
}

export function NameField() {
  const { business, set } = useBusiness();
  return (
    <TextField
      label="Nome do negócio"
      value={business.name}
      maxLength={80}
      autoComplete="organization"
      placeholder="Ex.: Padaria do Zé"
      onChange={(name) => set({ name })}
    />
  );
}

export function PlaceFields() {
  const { business, set } = useBusiness();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,7rem)] gap-5">
      <TextField
        label="Cidade"
        value={business.city}
        maxLength={80}
        autoComplete="address-level2"
        onChange={(city) => set({ city })}
      />
      <StateField
        value={business.state}
        onChange={(state) => set({ state: state as Business["state"] })}
      />
    </div>
  );
}

export function DescriptionField() {
  const { draft, business, set } = useBusiness();
  const needsDescription = offerMissing({
    ...draft,
    business: { ...business, description: "" },
  });
  return (
    <>
      <TextField
        label="Conte em poucas palavras o que você faz"
        // A named service or item says it too (missingToGenerate).
        optional={!needsDescription}
        multiline
        value={business.description}
        maxLength={500}
        hint={`Do seu jeito, com detalhes: o que você vende, para quem, desde quando.${
          offerMissing(draft)
            ? " Com menos de 60 letras aqui, você informa pelo menos um item no passo 4."
            : ""
        }`}
        onChange={(description) => set({ description })}
      />
      <DescriptionCoach category={business.category} description={business.description} />
    </>
  );
}

/** The year the business started; `check` says what is wrong with what was typed. */
export function useYearField() {
  const { business, set } = useBusiness();
  // The year as typed (E38): the draft gets a number only at 4 digits.
  const [year, setYear] = useState(() =>
    business.foundedYear ? String(business.foundedYear) : "",
  );
  const [yearDone, setYearDone] = useState(false);
  useEffect(() => {
    // A draft loaded or changed elsewhere: show its year, unless the text already says it.
    setYear((text) =>
      yearValue(text) === business.foundedYear
        ? text
        : business.foundedYear
          ? String(business.foundedYear)
          : text.length === 4
            ? ""
            : text,
    );
  }, [business.foundedYear]);
  return {
    check: () => {
      const problem = yearProblem(year, true);
      if (problem) setYearDone(true);
      return problem;
    },
    field: (
      <TextField
        label="Ano em que começou"
        optional
        inputMode="numeric"
        autoComplete="off"
        value={year}
        maxLength={4}
        placeholder="Ex.: 1998"
        error={yearProblem(year, yearDone) ?? undefined}
        onBlur={() => setYearDone(true)}
        onChange={(typed) => {
          const text = yearText(typed);
          setYear(text);
          // Typing again hides the "4 números" note until the person leaves the field.
          setYearDone(false);
          if (yearValue(text) !== business.foundedYear) set({ foundedYear: yearValue(text) });
        }}
      />
    ),
  };
}

/** The optional questions: what the site's text is written from. */
export function StoryCard() {
  const { draft, updateDraft } = useForm12();
  const story = draft.business?.story;
  return (
    <SectionCard
      name="Deixe o site com a sua cara"
      optional
      note="Faz diferença: o site usa só o que você contar. Nomes, lugares e detalhes concretos deixam o texto com a sua cara."
    >
      {storyQuestions.map(([key, question]) => (
        <TextField
          key={key}
          label={question}
          optional
          multiline
          value={story?.[key]}
          hint={storyHints[key]}
          maxLength={200}
          onChange={(answer) =>
            updateDraft((d) => ({
              ...d,
              business: { ...d.business, story: { ...d.business?.story, [key]: answer } },
            }))
          }
        />
      ))}
    </SectionCard>
  );
}

export const blockedTopicOf = ({ business }: FormDraft) =>
  blockedTopic(
    business?.name,
    business?.description,
    business?.categoryLabel,
    ...Object.values(business?.story ?? {}),
  );

export function BlockedNote({ topic }: { topic: string | null | undefined }) {
  if (!topic) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-destructive/40 bg-paper p-4 text-[0.9375rem]"
    >
      <p className="font-semibold">Esse tipo de negócio a gente não atende.</p>
      <p className="text-ink-soft">
        Pelo que você escreveu, o site seria sobre {topic}, e isso a BrotaSites não publica. Nada
        foi cobrado. Se entendemos errado, ajuste o texto acima.
      </p>
    </div>
  );
}

export function StateField({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (state: string) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-[0.9375rem] font-semibold">
        Estado
      </label>
      <select
        id={id}
        value={value ?? ""}
        autoComplete="address-level1"
        onChange={(event) => onChange(event.target.value)}
        className="h-13 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base text-ink outline-none transition-[border-color,box-shadow] duration-150 focus-visible:border-leaf focus-visible:ring-4 focus-visible:ring-leaf/15"
      >
        <option value="">UF</option>
        {brazilianStates.map((uf) => (
          <option key={uf} value={uf}>
            {uf}
          </option>
        ))}
      </select>
    </div>
  );
}
