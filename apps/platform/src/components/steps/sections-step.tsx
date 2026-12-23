"use client";

import {
  categoryInfo,
  type FormPageId,
  formPageIds,
  type PageChoiceId,
  pageChoicesOf,
  pagesOf,
  type SectionId,
  sectionsOf,
} from "@brotasites/schema/v1.2";
import {
  Award,
  Boxes,
  CircleHelp,
  Columns2,
  GraduationCap,
  Images,
  type LucideIcon,
  MapPin,
  Megaphone,
  MessageCircle,
  Package,
  Quote,
  Shapes,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { Switch } from "radix-ui";
import { useForm12 } from "@/lib/form-store";
import { cn } from "@/lib/utils";
import { StepForm } from "./step-form";

// Step 3 (E56 PR 5b, E59): the pages of the site, in three short groups. What each trade is
// offered comes from the page matrix (packages/schema, page-matrix.ts). A page only goes live
// with content: with little, it becomes a part of the home page (the hybrid rule).

type HomeId = "diferenciais" | "cta-final";
type Choice = { name: string; line: string; icon: LucideIcon };

const choices: Record<PageChoiceId | HomeId, Choice> = {
  sobre: { name: "Sobre", line: "A história do negócio", icon: Store },
  servicos: { name: "Serviços", line: "O que você faz", icon: Sparkles },
  galeria: { name: "Galeria", line: "Fotos do espaço e do trabalho", icon: Images },
  depoimentos: { name: "Depoimentos", line: "Opiniões reais e autorizadas", icon: Quote },
  faq: { name: "Dúvidas", line: "O que mais perguntam a você", icon: CircleHelp },
  cardapio: { name: "Cardápio", line: "O que você serve", icon: UtensilsCrossed },
  produtos: { name: "Produtos", line: "O que você vende", icon: ShoppingBag },
  precos: { name: "Preços", line: "Uma tabela com os valores", icon: Tag },
  pacotes: { name: "Pacotes", line: "Combinações prontas", icon: Package },
  promocoes: { name: "Promoções", line: "As ofertas do momento", icon: Megaphone },
  portfolio: { name: "Portfólio", line: "Fotos dos seus trabalhos", icon: Shapes },
  equipe: { name: "Equipe", line: "Quem atende", icon: Users },
  "cursos-turmas": { name: "Cursos e turmas", line: "O que você ensina", icon: GraduationCap },
  "antes-depois": { name: "Antes e depois", line: "O mesmo trabalho em 2 fotos", icon: Columns2 },
  "areas-atendidas": { name: "Onde atendemos", line: "Seus bairros e cidades", icon: MapPin },
  marcas: { name: "Marcas", line: "As que você vende ou usa", icon: Boxes },
  diferenciais: { name: "Diferenciais", line: "Por que escolher você", icon: Award },
  "cta-final": {
    name: "Chamada final",
    line: "Convite para falar com você",
    icon: MessageCircle,
  },
};

const homeIds: readonly HomeId[] = ["diferenciais", "cta-final"];

const isFormPage = (id: string): id is FormPageId =>
  (formPageIds as readonly string[]).includes(id);

export function SectionsStep() {
  return (
    <StepForm step="secoes">
      <PageChoices />
    </StepForm>
  );
}

export function PageChoices() {
  const { draft, updateDraft, identityLocked } = useForm12();
  const on = new Set<string>([...sectionsOf(draft), ...pagesOf(draft)]);
  const category = draft.business?.category;
  const { recommended, more } = pageChoicesOf(draft);
  const trade = draft.business?.categoryLabel ?? (category && categoryInfo(category)?.label);

  // Starts from the stored list: a page hidden for now is not taken out of the draft.
  function toggle(id: PageChoiceId | HomeId, enabled: boolean) {
    updateDraft((d) => {
      const page = isFormPage(id);
      const current = new Set<string>(page ? (d.pages ?? pagesOf(d)) : sectionsOf(d));
      if (enabled) current.add(id);
      else current.delete(id);
      return page
        ? { ...d, pages: [...current] as FormPageId[] }
        : { ...d, sections: [...current] as SectionId[] };
    });
  }

  const group = (title: string, ids: readonly (PageChoiceId | HomeId)[]) => (
    <section className="grid gap-3">
      <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
      <ul className="grid gap-2.5" aria-label={title}>
        {ids.map((id) => {
          // The profession's council does not allow them.
          const unavailable = id === "depoimentos" && category === "psicologia";
          return (
            <PageRow
              key={id}
              id={id}
              choice={choices[id]}
              line={unavailable ? "Sites de psicologia não mostram depoimentos" : undefined}
              on={!unavailable && on.has(id)}
              disabled={unavailable}
              onChange={(value) => toggle(id, value)}
            />
          );
        })}
      </ul>
    </section>
  );

  return (
    <>
      <p className="text-[0.9375rem] text-ink-soft">
        Início e Contato sempre aparecem. As outras só vão ao ar com conteúdo, que você põe{" "}
        {identityLocked ? "em Itens e Fotos" : "nos próximos passos"}.
      </p>
      {group(trade ? `Recomendadas para ${trade}` : "Recomendadas", recommended)}
      {group("Você também pode ter", more)}
      {group("Na página inicial", homeIds)}
    </>
  );
}

function PageRow({
  id,
  choice: { name, line: usual, icon: Icon },
  line = usual,
  on,
  disabled,
  onChange,
}: {
  id: string;
  choice: Choice;
  line?: string;
  on: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const switchId = `pagina-${id}`;
  const descriptionId = `${switchId}-descricao`;
  return (
    <li
      className={cn(
        "grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors duration-200",
        on ? "border-input" : "border-dashed border-border bg-paper",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn("size-5", on ? "text-leaf-deep" : "text-ink-soft")}
        strokeWidth={1.75}
      />
      <div className="min-w-0">
        <label htmlFor={switchId} className="text-base font-semibold">
          {name}
        </label>
        <p id={descriptionId} className="text-sm text-ink-soft">
          {line}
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
