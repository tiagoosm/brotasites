"use client";

import {
  type CatalogPageId,
  catalogPageIds,
  type FormDraft,
  offerMissing,
  pagesOf,
  sectionsOf,
} from "@brotasites/schema/v1.2";
import { ItemList, SectionCard, TextField } from "./fields";

// Step 4 (E56 PR 5b): what each page that is on needs. Facts stay as the client types them:
// names, prices, schedules, brands, numbers and the history never pass through the AI. Each
// card says the minimum for the page to show; under it the page simply stays off.

type Content = NonNullable<FormDraft["content"]>;
type CatalogItem = NonNullable<NonNullable<Content["catalog"]>[CatalogPageId]>[number];
type Member = NonNullable<Content["team"]>[number];
type Course = NonNullable<Content["courses"]>[number];
type Brand = { name: string };
type Value = { text: string };
type Figure = NonNullable<NonNullable<Content["about"]>["numbers"]>[number];

const catalogCards: Record<CatalogPageId, { name: string; item: string; example: string }> = {
  cardapio: { name: "Cardápio", item: "Item", example: "Ex.: Pão de queijo" },
  produtos: { name: "Produtos", item: "Produto", example: "Ex.: Vaso de cerâmica" },
  precos: { name: "Preços", item: "Item", example: "Ex.: Corte feminino" },
  pacotes: { name: "Pacotes", item: "Pacote", example: "Ex.: Festa infantil completa" },
  promocoes: { name: "Promoções", item: "Promoção", example: "Ex.: Café da manhã de domingo" },
};

const rows = <T,>(items: T[] | undefined, empty: T) =>
  items && items.length > 0 ? items : [empty];

export function PageContentCards({
  draft,
  set,
}: {
  draft: FormDraft;
  set: (patch: Partial<Content>) => void;
}) {
  const content = draft.content ?? {};
  const pages = new Set<string>(pagesOf(draft));
  const about = content.about ?? {};
  // A block with items may stay blank while something else says what the business offers.
  const spare = (patch: Partial<Content>) =>
    !offerMissing({ ...draft, content: { ...content, ...patch } });

  return (
    <>
      {catalogPageIds
        .filter((id) => pages.has(id))
        .map((id) => {
          const card = catalogCards[id];
          return (
            <SectionCard
              key={id}
              name={card.name}
              optional={spare({ catalog: { ...content.catalog, [id]: [] } })}
              note="Até 48. Aparece com pelo menos 1; com 7 ou mais, ganha página própria."
            >
              <ItemList<CatalogItem>
                items={rows(content.catalog?.[id], { name: "" })}
                max={48}
                itemName={card.item}
                addLabel={`Adicionar ${card.item.toLowerCase()}`}
                newItem={() => ({ name: "" })}
                onChange={(items) => set({ catalog: { ...content.catalog, [id]: items } })}
                renderItem={(item, update, index) => (
                  <>
                    <TextField
                      label="Nome"
                      value={item.name}
                      maxLength={60}
                      placeholder={index === 0 ? card.example : undefined}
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
                      placeholder="Ex.: R$ 12,90"
                      onChange={(price) => update({ price })}
                    />
                    <TextField
                      label="Grupo"
                      optional
                      value={item.category}
                      maxLength={40}
                      hint="Itens do mesmo grupo aparecem juntos. Ex.: Salgados."
                      onChange={(category) => update({ category })}
                    />
                  </>
                )}
              />
            </SectionCard>
          );
        })}

      {pages.has("cursos-turmas") && (
        <SectionCard
          name="Cursos e turmas"
          optional={spare({ courses: [] })}
          note="Até 24. Aparece com pelo menos 1."
        >
          <ItemList<Course>
            items={rows(content.courses, { name: "" })}
            max={24}
            itemName="Curso"
            addLabel="Adicionar curso ou turma"
            newItem={() => ({ name: "" })}
            onChange={(courses) => set({ courses })}
            renderItem={(item, update, index) => (
              <>
                <TextField
                  label="Nome"
                  value={item.name}
                  maxLength={60}
                  placeholder={index === 0 ? "Ex.: Inglês para adultos" : undefined}
                  onChange={(name) => update({ name })}
                />
                <TextField
                  label="Dias e horários"
                  optional
                  value={item.schedule}
                  maxLength={60}
                  placeholder="Ex.: terças e quintas, 19h"
                  onChange={(schedule) => update({ schedule })}
                />
                <TextField
                  label="Descrição"
                  optional
                  value={item.description}
                  maxLength={130}
                  onChange={(description) => update({ description })}
                />
                <TextField
                  label="Preço"
                  optional
                  value={item.price}
                  maxLength={30}
                  onChange={(price) => update({ price })}
                />
              </>
            )}
          />
        </SectionCard>
      )}

      {pages.has("equipe") && (
        <SectionCard name="Equipe" optional note="Até 16 pessoas. Aparece com pelo menos 1.">
          <ItemList<Member>
            items={rows(content.team, { name: "" })}
            max={16}
            itemName="Pessoa"
            addLabel="Adicionar pessoa"
            newItem={() => ({ name: "" })}
            onChange={(team) => set({ team })}
            renderItem={(item, update) => (
              <>
                <TextField
                  label="Nome"
                  value={item.name}
                  maxLength={60}
                  onChange={(name) => update({ name })}
                />
                <TextField
                  label="Função"
                  optional
                  value={item.role}
                  maxLength={60}
                  placeholder="Ex.: Cabeleireira"
                  onChange={(role) => update({ role })}
                />
                <TextField
                  label="Uma frase sobre a pessoa"
                  optional
                  value={item.bio}
                  maxLength={130}
                  onChange={(bio) => update({ bio })}
                />
              </>
            )}
          />
        </SectionCard>
      )}

      {pages.has("marcas") && (
        <SectionCard name="Marcas" optional note="Só o nome, sem logo. Aparece com pelo menos 3.">
          <ItemList<Brand>
            items={rows(
              (content.brands ?? []).map((name) => ({ name })),
              { name: "" },
            )}
            max={30}
            itemName="Marca"
            addLabel="Adicionar marca"
            newItem={() => ({ name: "" })}
            onChange={(brands) => set({ brands: brands.map((brand) => brand.name) })}
            renderItem={(item, update) => (
              <TextField
                label="Nome da marca"
                value={item.name}
                maxLength={40}
                onChange={(name) => update({ name })}
              />
            )}
          />
        </SectionCard>
      )}

      {(pages.has("portfolio") || pages.has("antes-depois")) && (
        <div className="grid gap-2 rounded-xl border border-input bg-card p-5 sm:p-6">
          <h2 className="font-display text-[1.375rem] leading-none">Fotos das páginas</h2>
          <p className="text-sm text-ink-soft">Use fotos reais do seu trabalho.</p>
          <p className="text-[0.9375rem] text-ink-soft">
            {pages.has("portfolio") &&
              "Na lista de fotos abaixo, marque “Portfólio” nas fotos dos seus trabalhos. A página aparece com pelo menos 3. "}
            {pages.has("antes-depois") &&
              "Para o antes e depois, marque uma foto como “Antes” e a seguinte como “Depois”. Elas formam pares na ordem em que aparecem."}
          </p>
        </div>
      )}

      {sectionsOf(draft).includes("sobre") && (
        <SectionCard
          name="Mais sobre o negócio"
          optional
          note="Com uma história longa ou valores e números, Sobre ganha página própria."
        >
          <TextField
            label="A história"
            optional
            multiline
            value={about.history}
            maxLength={1200}
            hint="Como começou, quem fundou, o que mudou. Do seu jeito."
            onChange={(history) => set({ about: { ...about, history } })}
          />
          <ItemList<Value>
            items={rows(
              (about.values ?? []).map((text) => ({ text })),
              { text: "" },
            )}
            max={6}
            itemName="Valor"
            addLabel="Adicionar valor"
            newItem={() => ({ text: "" })}
            onChange={(values) => set({ about: { ...about, values: values.map((v) => v.text) } })}
            renderItem={(item, update, index) => (
              <TextField
                label="O que vocês valorizam"
                value={item.text}
                maxLength={80}
                placeholder={index === 0 ? "Ex.: Ingredientes da região" : undefined}
                onChange={(text) => update({ text })}
              />
            )}
          />
          <ItemList<Figure>
            items={rows(about.numbers, { value: "", label: "" })}
            max={4}
            itemName="Número"
            addLabel="Adicionar número"
            newItem={() => ({ value: "", label: "" })}
            onChange={(numbers) => set({ about: { ...about, numbers } })}
            renderItem={(item, update, index) => (
              <>
                <TextField
                  label="Número"
                  value={item.value}
                  maxLength={12}
                  placeholder={index === 0 ? "Ex.: 25 anos" : undefined}
                  hint="Só números verdadeiros, que você pode comprovar."
                  onChange={(value) => update({ value })}
                />
                <TextField
                  label="O que ele conta"
                  value={item.label}
                  maxLength={40}
                  placeholder={index === 0 ? "Ex.: no mesmo endereço" : undefined}
                  onChange={(label) => update({ label })}
                />
              </>
            )}
          />
        </SectionCard>
      )}
    </>
  );
}

const filled = (...values: (string | undefined)[]) => values.some((value) => value?.trim());

/**
 * The page answers without blank rows, as the step checks them. Only the pages that are on (and
 * the about extras while Sobre is on) are checked: a card the client cannot see never blocks.
 */
export function cleanPageContent(content: Content, draft: FormDraft) {
  const pages = new Set<string>(pagesOf(draft));
  const about = sectionsOf(draft).includes("sobre") ? content.about : undefined;
  return {
    catalog: Object.fromEntries(
      Object.entries(content.catalog ?? {})
        .filter(([id]) => pages.has(id))
        .map(([id, items]) => [
          id,
          (items ?? []).filter((item) => filled(item.name, item.description, item.price)),
        ]),
    ),
    team: (pages.has("equipe") ? (content.team ?? []) : []).filter((item) =>
      filled(item.name, item.role, item.bio),
    ),
    courses: (pages.has("cursos-turmas") ? (content.courses ?? []) : []).filter((item) =>
      filled(item.name, item.description, item.schedule, item.price),
    ),
    brands: (pages.has("marcas") ? (content.brands ?? []) : []).filter((brand) => filled(brand)),
    about: about && {
      history: about.history,
      values: (about.values ?? []).filter((value) => filled(value)),
      numbers: (about.numbers ?? []).filter((item) => filled(item.value, item.label)),
    },
  };
}
