"use client";

import {
  beforeAfterFormFamilies,
  type FormPageId,
  familyInfo,
  familyOf,
  formPageIds,
  pagesOf,
  type SectionId,
  sectionsOf,
} from "@brotasites/schema/v1.2";
import { ChevronDown, Lock } from "lucide-react";
import { Switch } from "radix-ui";
import { useEffect, useState } from "react";
import { useForm12 } from "@/lib/form-store";
import { cn } from "@/lib/utils";
import { StepForm } from "./step-form";

// Step 3 (E56 PR 5b): the pages of the site. The family's recommended pages come on and lead
// the list; the rest wait under "Mais páginas" (Hick: a short first choice). A page only goes
// live with content: with little, it becomes a part of the home page (the hybrid rule).

type Choice = { id: SectionId | FormPageId; name: string; description: string };

const pageChoices: Record<string, Omit<Choice, "id">> = {
  sobre: { name: "Sobre", description: "A história do negócio e o que ele tem de especial." },
  servicos: { name: "Serviços", description: "O que você oferece, com uma linha sobre cada um." },
  galeria: { name: "Galeria", description: "Fotos do espaço, dos produtos ou do trabalho." },
  depoimentos: {
    name: "Depoimentos",
    description: "Opiniões reais e autorizadas. Só aparece se houver pelo menos uma.",
  },
  faq: { name: "Dúvidas", description: "Respostas para as perguntas que mais aparecem." },
  cardapio: { name: "Cardápio", description: "O que você serve, com preço se quiser." },
  produtos: { name: "Produtos", description: "O que a loja vende, com preço se quiser." },
  precos: { name: "Preços", description: "Uma tabela simples com o valor de cada serviço." },
  pacotes: { name: "Pacotes", description: "Combinações prontas, como festa ou ensaio completo." },
  promocoes: { name: "Promoções", description: "As ofertas do momento, do seu jeito." },
  portfolio: {
    name: "Portfólio",
    description: "Trabalhos que você já fez. Aparece com pelo menos 3 fotos.",
  },
  equipe: { name: "Equipe", description: "Quem atende, com a função de cada pessoa." },
  "cursos-turmas": {
    name: "Cursos e turmas",
    description: "Cada curso ou turma, com horário e preço se quiser.",
  },
  "antes-depois": {
    name: "Antes e depois",
    description: "Fotos reais de um trabalho seu, antes e depois.",
  },
  "areas-atendidas": {
    name: "Onde atendemos",
    description: "Os bairros e cidades que você atende (você informa no Contato).",
  },
  marcas: {
    name: "Marcas",
    description: "As marcas que você vende ou usa. Aparece com pelo menos 3.",
  },
};

const sectionPages: SectionId[] = ["sobre", "servicos", "galeria", "depoimentos", "faq"];

const homeChoices: Choice[] = [
  {
    id: "diferenciais",
    name: "Diferenciais",
    description: "Por que escolher você. Aparece com pelo menos 3.",
  },
  { id: "cta-final", name: "Chamada final", description: "Um último convite para falar com você." },
];

const isFormPage = (id: string): id is FormPageId =>
  (formPageIds as readonly string[]).includes(id);

export function SectionsStep() {
  const { draft, updateDraft } = useForm12();
  const sections = new Set<string>(sectionsOf(draft));
  const pages = new Set<string>(pagesOf(draft));
  const family = familyOf(draft.business?.category);
  const psychology = draft.business?.category === "psicologia";
  const recommended = family
    ? familyInfo[family].recommendedPages.filter((id) => id !== "contato")
    : ["servicos", "sobre"];
  const available = [...sectionPages, ...formPageIds].filter(
    (id) => id !== "antes-depois" || (family && beforeAfterFormFamilies.includes(family)),
  );
  const first = recommended.filter((id) => available.includes(id as never));
  const more = available.filter((id) => !first.includes(id));

  function toggle(id: string, enabled: boolean) {
    updateDraft((d) => {
      if (isFormPage(id)) {
        const current = new Set(pagesOf(d));
        if (enabled) current.add(id);
        else current.delete(id);
        return { ...d, pages: [...current] };
      }
      const current = new Set(sectionsOf(d));
      if (enabled) current.add(id as SectionId);
      else current.delete(id as SectionId);
      return { ...d, sections: [...current] };
    });
  }

  const row = (id: string) => {
    const choice = pageChoices[id];
    if (!choice) return null;
    const unavailable = id === "depoimentos" && psychology;
    const on = !unavailable && (isFormPage(id) ? pages.has(id) : sections.has(id));
    return (
      <PageRow
        key={id}
        id={id}
        name={choice.name}
        description={
          unavailable
            ? "Sites de psicologia não mostram depoimentos, pelas regras do conselho."
            : choice.description
        }
        on={on}
        disabled={unavailable}
        onChange={(value) => toggle(id, value)}
      />
    );
  };
  const moreOn = more.filter((id) => (isFormPage(id) ? pages.has(id) : sections.has(id))).length;
  // Open at first when one of its pages is on; then only the client opens or closes it.
  // A draft that loads later opens it too; switching a page off never closes it under the focus.
  const [moreOpen, setMoreOpen] = useState(moreOn > 0);
  const anyMoreOn = moreOn > 0;
  useEffect(() => {
    if (anyMoreOn) setMoreOpen(true);
  }, [anyMoreOn]);

  return (
    <StepForm step="secoes">
      <p className="text-[0.9375rem] text-ink-soft">
        Uma página só vai para o ar quando tiver conteúdo. Com pouco, ela vira um trecho da página
        inicial. Você completa tudo no próximo passo.
      </p>
      <ul className="grid gap-2.5" aria-label="Páginas do seu site">
        <FixedRow
          name="Início"
          description="Nome, uma frase de apresentação e o botão principal."
        />
        {first.map(row)}
        <FixedRow
          name="Contato"
          description="Canais, endereço ou área atendida e horários, em todas as páginas."
        />
      </ul>

      {more.length > 0 && (
        <details
          className="group grid gap-3"
          open={moreOpen}
          onToggle={(event) => setMoreOpen(event.currentTarget.open)}
        >
          <summary className="touch-target flex cursor-pointer list-none items-center gap-2 font-semibold text-leaf-deep">
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform duration-200 group-open:rotate-180"
            />
            Mais páginas
            {moreOn > 0 && (
              <span className="tag text-ink-soft">
                {moreOn} {moreOn === 1 ? "ligada" : "ligadas"}
              </span>
            )}
          </summary>
          <ul className="mt-3 grid gap-2.5" aria-label="Mais páginas">
            {more.map(row)}
          </ul>
        </details>
      )}

      <div className="grid gap-2.5">
        <h2 className="text-[1.0625rem] font-semibold">Na página inicial</h2>
        <ul className="grid gap-2.5" aria-label="Partes da página inicial">
          {homeChoices.map((choice) => (
            <PageRow
              key={choice.id}
              id={choice.id}
              name={choice.name}
              description={choice.description}
              on={sections.has(choice.id)}
              onChange={(value) => toggle(choice.id, value)}
            />
          ))}
        </ul>
      </div>
    </StepForm>
  );
}

function PageRow({
  id,
  name,
  description,
  on,
  disabled,
  onChange,
}: {
  id: string;
  name: string;
  description: string;
  on: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const switchId = `pagina-${id}`;
  const descriptionId = `${switchId}-descricao`;
  return (
    <li
      className={cn(
        "grid grid-cols-[1fr_auto] items-center gap-4 rounded-xl border bg-card p-4 transition-colors duration-200",
        on ? "border-input" : "border-dashed border-border bg-paper",
      )}
    >
      <div className="min-w-0">
        <label htmlFor={switchId} className="text-[1.0625rem] font-semibold">
          {name}
        </label>
        <p id={descriptionId} className="mt-0.5 text-sm text-ink-soft">
          {description}
        </p>
      </div>
      <Switch.Root
        id={switchId}
        aria-describedby={descriptionId}
        checked={on}
        disabled={disabled}
        onCheckedChange={onChange}
        className="touch-target relative h-7 w-12 shrink-0 cursor-pointer rounded-full bg-line-strong transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-leaf"
      >
        <Switch.Thumb className="block size-6 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[var(--ease-out)] data-[state=checked]:translate-x-[1.375rem]" />
      </Switch.Root>
    </li>
  );
}

function FixedRow({ name, description }: { name: string; description: string }) {
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-4 rounded-xl border border-input bg-card p-4">
      <div>
        <p className="text-[1.0625rem] font-semibold">{name}</p>
        <p className="mt-0.5 text-sm text-ink-soft">{description}</p>
      </div>
      <span className="tag inline-flex items-center gap-1.5 text-ink-soft">
        <Lock aria-hidden="true" className="size-3.5" />
        Sempre aparece
      </span>
    </li>
  );
}
