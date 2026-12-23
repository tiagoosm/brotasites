"use client";

import {
  type AnySiteConfig,
  blockedTopic,
  businessAnswersSchema,
  type EditArea,
  type FormDraft,
  pageTips,
  textFields,
  withClientEdits,
} from "@brotasites/schema/v1.3";
import { useEffect, useMemo, useRef, useState } from "react";
import { Tip } from "@/components/shared/tip";
import { holdAssets, uploadsPending } from "@/components/steps/asset-upload";
import { ApprovedColors, LogoCard } from "@/components/steps/brand-step";
import {
  BlockedNote,
  blockedTopicOf,
  DescriptionField,
  NameField,
  PlaceFields,
  StoryCard,
  useYearField,
} from "@/components/steps/business-step";
import {
  ContactCards,
  contactProblem,
  HoursCard,
  withContactDefaults,
} from "@/components/steps/contact-step";
import { contentProblem, ItemCards, useContent } from "@/components/steps/content-step";
import { SectionCard, TextField } from "@/components/steps/fields";
import { AboutCard } from "@/components/steps/page-content";
import { PhotosCard } from "@/components/steps/photos-card";
import { PageChoices } from "@/components/steps/sections-step";
import { Button } from "@/components/ui/button";
import { BufferedForm, type FormAccount, forgetLocalAnswers, useForm12 } from "@/lib/form-store";
import { finishEdit, heroProblem } from "@/lib/site-edits";
import { type SiteWithDraft, saveDraft } from "@/lib/sites";
import { getBrowserSupabase } from "@/lib/supabase/client";

// One panel of "Editar" (E59 PR 5): the cards of the form's steps over a copy of the answers.
// "Salvar" keeps the change with the others waiting for "Atualizar meu site"; "Cancelar" drops
// the copy, and no file is deleted before one of the two.

interface PanelProps {
  area: EditArea;
  title: string;
  site: SiteWithDraft;
  account: FormAccount;
  config: AnySiteConfig | null;
  /** The answers as the panel opens them (lib/site-edits.ts). */
  opened: FormDraft;
  /** With the answers saved, or null when there was nothing to save. */
  onClose: (saved: FormDraft | null) => void;
}

export function EditPanel(props: PanelProps) {
  const kept = useRef(props.site.draft);
  useEffect(() => holdAssets(() => kept.current), []);
  return (
    <BufferedForm site={props.site} account={props.account} initial={props.opened}>
      <PanelForm
        {...props}
        onKeep={(draft) => {
          kept.current = draft;
        }}
      />
    </BufferedForm>
  );
}

function PanelForm({
  area,
  title,
  site,
  config,
  opened,
  onClose,
  onKeep,
}: PanelProps & { onKeep: (draft: FormDraft) => void }) {
  const { draft } = useForm12();
  const [problem, setProblem] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const year = useYearField();
  const fields = useMemo(
    () => (config ? textFields(withClientEdits(config, opened)) : []),
    [config, opened],
  );
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const changed = finishEdit(area, site.draft, opened, draft) !== null;
  useEffect(() => {
    if (!changed) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [changed]);

  function check(): string | null {
    if (uploadsPending()) return "Espere a foto terminar de enviar.";
    switch (area) {
      case "contato":
      case "horarios":
        return contactProblem(draft);
      case "itens":
      case "fotos":
        return contentProblem(draft);
      case "textos": {
        const texts = draft.edits?.texts ?? {};
        const empty = fields.find((f) => !f.optional && texts[f.path]?.trim() === "");
        if (empty) return `Escreva o texto de “${empty.group}: ${empty.label}”.`;
        const hero = heroProblem(config, texts);
        if (hero) return hero;
        const topic = blockedTopicOf(draft) || blockedTopic(...Object.values(texts));
        if (topic) return `Não atendemos negócios de ${topic}.`;
        const yearIssue = year.check();
        if (yearIssue) return yearIssue;
        const { name = "", city = "", description = "" } = draft.business ?? {};
        const parsed = businessAnswersSchema.safeParse({
          ...draft.business,
          name,
          city,
          description,
        });
        if (!parsed.success) return parsed.error.issues[0]?.message ?? "Confira as respostas.";
        return contentProblem(draft);
      }
      default:
        return null;
    }
  }

  async function save() {
    setTried(true);
    const found = check();
    setProblem(found);
    if (found) {
      requestAnimationFrame(() => alert.current?.focus());
      return;
    }
    const answers = area === "contato" || area === "horarios" ? withContactDefaults(draft) : draft;
    const next = finishEdit(area, site.draft, opened, answers);
    if (!next) return onClose(null);
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setSaving(true);
    try {
      await saveDraft(supabase, site.id, next, site.completed);
      onKeep(next);
      forgetLocalAnswers(site.id);
      onClose(next);
    } catch {
      setProblem("Não foi possível salvar agora. O que você mudou continua aqui: tente de novo.");
      setSaving(false);
      requestAnimationFrame(() => alert.current?.focus());
    }
  }

  return (
    <form
      noValidate
      aria-labelledby="painel-titulo"
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (!saving) void save();
      }}
    >
      <h3
        id="painel-titulo"
        ref={heading}
        tabIndex={-1}
        className="font-display text-[1.75rem] leading-tight outline-none"
      >
        {title}
      </h3>
      {area === "textos" && <TextCards fields={fields} year={year.field} />}
      {area === "fotos" && <PhotosCard />}
      {area === "contato" && <ContactCards checkNow={tried} />}
      {area === "horarios" && <HoursCard />}
      {area === "itens" && <ItemCards />}
      {area === "cores" && (
        <>
          <ApprovedColors />
          <LogoCard />
        </>
      )}
      {area === "paginas" && (
        <>
          <PageTips />
          <PageChoices />
        </>
      )}
      <div className="sticky bottom-0 z-10 -mx-5 grid gap-3 border-t border-border bg-paper px-5 py-4 sm:-mx-8 sm:px-8">
        <p
          ref={alert}
          role="alert"
          tabIndex={-1}
          className="text-[0.9375rem] font-semibold text-destructive outline-none empty:hidden"
        >
          {problem}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" aria-busy={saving || undefined} disabled={saving}>
            {saving ? "Salvando…" : "Salvar"}
          </Button>
          <Button
            type="button"
            size="lg"
            variant="ghost"
            disabled={saving}
            onClick={() => onClose(null)}
          >
            Cancelar
          </Button>
        </div>
      </div>
    </form>
  );
}

/** The site's own words, group by group, then what the client told about the business. */
function TextCards({
  fields,
  year,
}: {
  fields: ReturnType<typeof textFields>;
  year: React.ReactNode;
}) {
  const { updateDraft } = useForm12();
  const { draft, set } = useContent();
  const groups = [...new Set(fields.map((field) => field.group))];
  const texts = draft.edits?.texts ?? {};
  return (
    <>
      {groups.map((group) => (
        <SectionCard key={group} name={group}>
          {fields
            .filter((field) => field.group === group)
            .map((field) => (
              <TextField
                key={field.path}
                label={field.label}
                optional={field.optional}
                multiline={field.multiline}
                maxLength={field.max}
                value={texts[field.path] ?? field.value}
                onChange={(value) =>
                  updateDraft((d) => ({
                    ...d,
                    edits: { ...d.edits, texts: { ...d.edits?.texts, [field.path]: value } },
                  }))
                }
              />
            ))}
        </SectionCard>
      ))}
      <AboutCard draft={draft} set={set} />
      <SectionCard name="Nome e cidade">
        <NameField />
        <PlaceFields />
      </SectionCard>
      <details className="group rounded-xl border border-input bg-card">
        <summary className="cursor-pointer px-5 py-4 text-base font-semibold">
          Conte mais e receba textos novos
        </summary>
        <div className="grid gap-5 px-5 pb-5">
          <p className="text-sm text-ink-soft">
            Mudou algo aqui, escrevemos os textos do site de novo. Os que você mesmo escreveu ficam
            como estão.
          </p>
          <DescriptionField />
          {year}
          <StoryCard />
        </div>
      </details>
      <BlockedNote topic={blockedTopicOf(draft)} />
    </>
  );
}

/** E56 PR 5b: what would earn the site a page, from the answers as they are now. */
function PageTips() {
  const { draft } = useForm12();
  const tips = pageTips(draft);
  if (tips.length === 0) return null;
  return (
    <Tip>
      <p className="font-semibold">Para ganhar páginas</p>
      <ul className="mt-1 grid list-disc gap-1 pl-5">
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </Tip>
  );
}
