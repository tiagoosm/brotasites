"use client";

import {
  allowsPrices,
  type CatalogPageId,
  catalogPageIds,
  costAnswered,
  type FormDraft,
  offerMissing,
  pagesOf,
  sectionsOf,
} from "@brotasites/schema/v1.2";
import { discardAsset } from "./asset-upload";
import { ItemList, SectionCard, TextField } from "./fields";
import { ItemPhoto } from "./item-photo";
import { askingPrice, PriceField } from "./price-field";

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

/** A change to the answers; a function gets the current ones (an upload may end at any time). */
export type SetContent = (
  patch: Partial<Content> | ((current: Content) => Partial<Content>),
) => void;

const catalogCards: Record<CatalogPageId, { name: string; item: string; example: string }> = {
  cardapio: { name: "Cardápio", item: "Item", example: "Ex.: Pão de queijo" },
  produtos: { name: "Produtos", item: "Produto", example: "Ex.: Vaso de cerâmica" },
  pacotes: { name: "Pacotes", item: "Pacote", example: "Ex.: Festa infantil completa" },
  promocoes: { name: "Promoções", item: "Promoção", example: "Ex.: Café da manhã de domingo" },
};

const rows = <T,>(items: T[] | undefined, empty: T) =>
  items && items.length > 0 ? items : [empty];

export function PageContentCards({ draft, set }: { draft: FormDraft; set: SetContent }) {
  const content = draft.content ?? {};
  const pages = new Set<string>(pagesOf(draft));
  const priced = allowsPrices(draft.business?.category);
  const blank = priced ? { name: "", cost: null } : { name: "" };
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
                newItem={() => blank}
                onChange={(items) =>
                  set((current) => ({ catalog: { ...current.catalog, [id]: items } }))
                }
                onRemove={(item) => discardAsset(item.photo?.assetId)}
                renderItem={(item, change, index) => {
                  const update = (patch: Partial<CatalogItem>) =>
                    change(askingPrice(item, patch, priced));
                  return (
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
                      {priced && <PriceField item={item} onChange={(cost) => update({ cost })} />}
                      <TextField
                        label="Grupo"
                        optional
                        value={item.category}
                        maxLength={40}
                        hint="Itens do mesmo grupo aparecem juntos. Ex.: Salgados."
                        onChange={(category) => update({ category })}
                      />
                      <ItemPhoto photo={item.photo} onChange={(photo) => update({ photo })} />
                    </>
                  );
                }}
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
            newItem={() => blank}
            onChange={(courses) => set({ courses })}
            onRemove={(item) => discardAsset(item.photo?.assetId)}
            renderItem={(item, change, index) => {
              const update = (patch: Partial<Course>) => change(askingPrice(item, patch, priced));
              return (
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
                  {priced && <PriceField item={item} onChange={(cost) => update({ cost })} />}
                  <ItemPhoto photo={item.photo} onChange={(photo) => update({ photo })} />
                </>
              );
            }}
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
            onRemove={(item) => discardAsset(item.photo?.assetId)}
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
                <ItemPhoto person photo={item.photo} onChange={(photo) => update({ photo })} />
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
    </>
  );
}

/** The history, the values and the numbers: what makes Sobre a page of its own. */
export function AboutCard({ draft, set }: { draft: FormDraft; set: SetContent }) {
  if (!sectionsOf(draft).includes("sobre")) return null;
  const about = draft.content?.about ?? {};
  return (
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
          (items ?? []).filter(
            (item) =>
              filled(item.name, item.description, item.price) ||
              item.photo ||
              costAnswered(item.cost),
          ),
        ]),
    ),
    team: (pages.has("equipe") ? (content.team ?? []) : []).filter(
      (item) => filled(item.name, item.role, item.bio) || item.photo,
    ),
    courses: (pages.has("cursos-turmas") ? (content.courses ?? []) : []).filter(
      (item) =>
        filled(item.name, item.description, item.schedule, item.price) ||
        item.photo ||
        costAnswered(item.cost),
    ),
    brands: (pages.has("marcas") ? (content.brands ?? []) : []).filter((brand) => filled(brand)),
    about: about && {
      history: about.history,
      values: (about.values ?? []).filter((value) => filled(value)),
      numbers: (about.numbers ?? []).filter((item) => filled(item.value, item.label)),
    },
  };
}
