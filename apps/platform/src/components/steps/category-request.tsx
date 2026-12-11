"use client";

import type { Classification } from "@brotasites/ai/classify";
import { categoryInfo, familyInfo } from "@brotasites/schema/v1.2";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// E56, "Não achei o meu" (docs/categories.md): the client describes the business in their own
// words, the platform answers with the nearest type and its family, and the client confirms or
// goes back to the list. The words they typed become the label the texts use.

const POLL_MS = 2000;
const POLL_TRIES = 15;
const LABEL_MAX = 60;

type Answer =
  | { requestId?: string; state: "pending" }
  | {
      requestId?: string;
      state: "done";
      result: Classification;
    };

type Phase =
  | { kind: "idle" }
  | { kind: "asking" }
  | { kind: "answered"; requestId?: string; result: Classification; asked: string }
  | { kind: "failed"; message: string };

const FAILED =
  "Não foi possível entender agora. Tente de novo ou escolha o mais parecido na lista.";

export function CategoryRequest({
  siteId,
  onConfirm,
  onClose,
}: {
  siteId: string;
  onConfirm: (categoryId: string, label: string | undefined) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const alive = useRef(true);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    alive.current = true;
    input.current?.focus();
    return () => {
      alive.current = false;
    };
  }, []);

  async function ask() {
    const typed = text.trim();
    if (typed.length < 3) {
      setPhase({ kind: "failed", message: "Escreva pelo menos 3 letras." });
      return;
    }
    setPhase({ kind: "asking" });
    try {
      const response = await fetch(`/api/sites/${siteId}/categoria`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: typed }),
      });
      let answer = (await response.json().catch(() => ({}))) as Answer & { error?: string };
      if (!response.ok) throw new Error(answer.error ?? FAILED);
      for (let tries = 0; answer.state === "pending" && tries < POLL_TRIES; tries++) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        if (!alive.current) return;
        const next = await fetch(
          `/api/sites/${siteId}/categoria?pedido=${encodeURIComponent(answer.requestId ?? "")}`,
          { cache: "no-store" },
        );
        answer = (await next.json().catch(() => ({}))) as Answer & { error?: string };
        if (!next.ok) throw new Error(answer.error ?? FAILED);
      }
      if (!alive.current) return;
      if (answer.state !== "done") throw new Error(FAILED);
      setPhase({
        kind: "answered",
        requestId: answer.requestId,
        result: answer.result,
        asked: typed,
      });
    } catch (caught) {
      if (alive.current) {
        setPhase({ kind: "failed", message: caught instanceof Error ? caught.message : FAILED });
      }
    }
  }

  // The label is the text that was classified, never what the field holds now.
  function confirm(requestId: string | undefined, categoryId: string, asked: string) {
    const typed = asked.replace(/\s+/g, " ");
    const label = typed.length >= 2 && typed.length <= LABEL_MAX ? typed : undefined;
    onConfirm(categoryId, label);
    if (requestId) {
      // Only feeds the team's queue: the answer is already in the draft.
      void fetch(`/api/sites/${siteId}/categoria`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId, categoryId }),
      }).catch(() => undefined);
    }
  }

  const answered = phase.kind === "answered" ? phase : null;
  const found =
    answered?.result.status === "found" ? categoryInfo(answered.result.categoryId) : undefined;

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="grid gap-3 rounded-lg border border-line bg-card p-4"
    >
      <h3 id={`${id}-title`} className="text-[0.9375rem] font-semibold">
        Conte com as suas palavras
      </h3>
      <div className="grid gap-3">
        <label htmlFor={`${id}-text`} className="text-sm text-ink-soft">
          Que tipo de negócio é o seu?
        </label>
        <Input
          ref={input}
          id={`${id}-text`}
          value={text}
          readOnly={phase.kind === "asking"}
          maxLength={120}
          autoComplete="off"
          placeholder="Ex.: escola de capoeira para crianças"
          onKeyDown={(event) => {
            // Inside the step's own form: Enter asks here instead of sending the step.
            if (event.key === "Enter") {
              event.preventDefault();
              if (phase.kind !== "asking") void ask();
            }
          }}
          onChange={(event) => {
            setText(event.target.value);
            setPhase({ kind: "idle" });
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            className="h-11"
            type="button"
            variant="secondary"
            disabled={phase.kind === "asking"}
            onClick={() => void ask()}
          >
            {phase.kind === "asking" ? "Procurando…" : "Procurar"}
          </Button>
          <Button type="button" variant="ghost" className="h-11" onClick={onClose}>
            Voltar para a lista
          </Button>
        </div>
      </div>
      <div role="status" aria-live="polite" className="grid gap-3 text-[0.9375rem]">
        {phase.kind === "failed" && <p className="text-destructive">{phase.message}</p>}
        {answered && found && (
          <p>
            Entendi como: <strong>{found.label}</strong>{" "}
            <span className="text-ink-soft">({familyInfo[found.family].label})</span>
          </p>
        )}
        {answered?.result.status === "blocked" && (
          <p className="text-destructive">
            {answered.result.topic
              ? `Não atendemos negócios de ${answered.result.topic}.`
              : "Esse tipo de negócio não é atendido pela BrotaSites."}
          </p>
        )}
        {answered?.result.status === "unknown" && (
          <p>
            Não consegui entender esse tipo. Descreva com outras palavras ou escolha o mais parecido
            na lista.
          </p>
        )}
      </div>
      {answered && found && (
        <div className="flex flex-wrap gap-2">
          <Button
            className="h-11"
            type="button"
            variant="secondary"
            onClick={() => confirm(answered.requestId, found.id, answered.asked)}
          >
            Está certo
          </Button>
          <Button type="button" variant="outline" className="h-11" onClick={onClose}>
            Escolher outro
          </Button>
        </div>
      )}
    </section>
  );
}
