"use client";

import {
  addPhoto,
  familyOf,
  hasConsent,
  listPhotos,
  movePhoto,
  type PhotoAnswer,
  type PhotoPlace,
  type PhotoPlaces,
  pagesOf,
  photoIdeas,
  photoPlacesOf,
  photoTip,
  placeOf,
  removePhoto,
  sectionsOf,
} from "@brotasites/schema/v1.2";
import { ArrowLeft, ArrowRight, GripVertical, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Tip } from "@/components/shared/tip";
import { Button } from "@/components/ui/button";
import { limits } from "@/config/limits";
import { useForm12 } from "@/lib/form-store";
import { cn } from "@/lib/utils";
import {
  AdjustField,
  PhotoHint,
  PickFiles,
  UploadStatus,
  useAssetUrls,
  useUploader,
} from "./asset-upload";
import { labelClass, SectionCard, TextField } from "./fields";
import { PeopleFields } from "./people-fields";
import { type DropTarget, usePhotoDrag } from "./use-photo-drag";

// E59: the general photos, each block a place of the site. What a block shows is what the site
// shows (`placePhotos`, read by the config too). A draft from before is only shown that way; the
// first change writes the places down.

const names: Record<string, string> = {
  hero: "Foto principal",
  sobre: "Sobre",
  galeria: "Galeria",
  portfolio: "Portfólio",
};
/** "Antes 2": the place as the list and the announcement say it. */
function nameOf(place: PhotoPlace, pairs: number) {
  const [side, at] = place.split(":");
  if (at === undefined) return names[place] ?? place;
  return `${side === "antes" ? "Antes" : "Depois"}${pairs > 1 ? ` ${Number(at) + 1}` : ""}`;
}
const isList = (place: PhotoPlace) => place === "galeria" || place === "portfolio";

const focusLater = (selector: string) =>
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());

export function PhotosCard() {
  const { draft, updateDraft } = useForm12();
  const places = photoPlacesOf(draft);
  const family = familyOf(draft.business?.category) ?? "professionals";
  const photos = listPhotos(places);
  const pages = new Set<string>(pagesOf(draft));
  const sections = new Set<string>(sectionsOf(draft));
  const [selected, setSelected] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const uploader = useUploader("image");
  const [urls, remember] = useAssetUrls(photos.map((photo) => photo.assetId));
  const now = useRef(places);
  useEffect(() => {
    now.current = places;
  });
  const room = limits.photos.general - photos.length;
  const pairs = places.pairs.length + (room > 0 || places.pairs.length === 0 ? 1 : 0);

  // Always over the current draft: an upload ends after the client typed or moved something.
  const change = (update: (places: PhotoPlaces) => PhotoPlaces) =>
    updateDraft((d) => ({
      ...d,
      content: { ...d.content, photos: listPhotos(update(photoPlacesOf(d))), photosPlaced: true },
    }));
  const edit = (assetId: string, patch: Partial<PhotoAnswer>) =>
    updateDraft((d) => ({
      ...d,
      content: {
        ...d.content,
        photosPlaced: true,
        photos: listPhotos(photoPlacesOf(d)).map((photo) =>
          photo.assetId === assetId ? { ...photo, ...patch } : photo,
        ),
      },
    }));

  function move(assetId: string, to: PhotoPlace, beforeId?: string) {
    change((current) => movePhoto(current, assetId, to, beforeId));
    setSaid(`Foto movida para ${nameOf(to, pairs)}.`);
    // Its options open again under the new block: the focus follows the photo there.
    if (document.activeElement?.closest("[data-options]") && !samePlace(assetId, to))
      focusLater(`[data-photo="${assetId}"] button`);
  }
  const samePlace = (assetId: string, to: PhotoPlace) => placeOf(places, assetId) === to;
  function drop(assetId: string, { place, over }: DropTarget) {
    if (!isList(place) || !over) return move(assetId, place);
    const list = places[place as "galeria" | "portfolio"].map((photo) => photo.assetId);
    const from = list.indexOf(assetId);
    const at = list.indexOf(over);
    // Forwards it lands after the photo under it, backwards before it.
    move(assetId, place, from >= 0 && from < at ? list[at + 1] : over);
  }
  const drag = usePhotoDrag(drop);

  function send(files: File[], place: PhotoPlace) {
    const several = isList(place);
    const open = selected;
    let first = true;
    // The pair by its other photo: a pair removed during the upload renumbers the next ones.
    const [side, at] = place.split(":");
    const other = side === "antes" ? "depois" : "antes";
    const partner = at ? places.pairs[Number(at)]?.[other]?.assetId : undefined;
    const target = (current: PhotoPlaces): PhotoPlace => {
      if (!partner) return place;
      const index = current.pairs.findIndex((pair) => pair[other]?.assetId === partner);
      return `${side as "antes" | "depois"}:${index < 0 ? current.pairs.length : index}`;
    };
    void uploader.upload(files.slice(0, several ? room : 1), (assetId, url) => {
      remember(assetId, url);
      change((current) => {
        const { places: next, replaced } = addPhoto(
          current,
          { assetId, alt: "", adjust: true },
          target(current),
        );
        // A photo moved here during the upload is kept, in the gallery.
        return replaced ? addPhoto(next, replaced, "galeria").places : next;
      });
      // Not over a photo the client opened meanwhile: they may be typing in its options.
      if (first) setSelected((current) => (current === open ? assetId : current));
      first = false;
    });
  }
  function replace(old: string, files: File[]) {
    void uploader.upload(files.slice(0, 1), (assetId, url) => {
      // Removed during the upload: there is nothing left to replace.
      if (!placeOf(now.current, old)) return uploader.discard(assetId);
      remember(assetId, url);
      updateDraft((d) => ({
        ...d,
        content: {
          ...d.content,
          photosPlaced: true,
          // Another picture: what was said about the old one no longer holds.
          photos: listPhotos(photoPlacesOf(d)).map((photo) =>
            photo.assetId === old
              ? { assetId, alt: "", adjust: true, use: photo.use, pair: photo.pair }
              : photo,
          ),
        },
      }));
      uploader.discard(old);
      setSelected((current) => (current === old ? assetId : current));
    });
  }

  const everyPlace: PhotoPlace[] = [
    "hero",
    ...(sections.has("sobre") || places.sobre ? (["sobre"] as const) : []),
    ...(sections.has("galeria") || places.galeria.length ? (["galeria"] as const) : []),
    ...(pages.has("portfolio") ? (["portfolio"] as const) : []),
    ...(pages.has("antes-depois")
      ? Array.from({ length: pairs }, (_, i) => [
          `antes:${i}` as const,
          `depois:${i}` as const,
        ]).flat()
      : []),
  ];

  const tile = (photo: PhotoAnswer, place: PhotoPlace) => (
    <Tile
      key={photo.assetId}
      photo={photo}
      place={place}
      url={urls[photo.assetId]}
      selected={selected === photo.assetId}
      drag={drag}
      onSelect={() => setSelected(selected === photo.assetId ? null : photo.assetId)}
      onRemove={() => {
        uploader.discard(photo.assetId);
        change((current) => removePhoto(current, photo.assetId));
        setSaid("Foto removida.");
        focusLater(`[data-drop="${place}"] :is(button, input)`);
      }}
    />
  );
  const slot = (place: PhotoPlace, label: string) =>
    room > 0 && (
      <Slot
        key="slot"
        place={place}
        label={label}
        multiple={isList(place)}
        disabled={uploader.busy > 0}
        over={drag.over?.place === place && !drag.over.over}
        onFiles={(files) => send(files, place)}
      />
    );
  /** The open photo's options, under the block it is in. */
  const options = (inBlock: (place: PhotoPlace) => boolean) => {
    const photo = photos.find((item) => item.assetId === selected);
    const place = photo && placeOf(places, photo.assetId);
    if (!photo || !place || !inBlock(place)) return null;
    const list = isList(place) ? places[place as "galeria" | "portfolio"] : [];
    return (
      <Options
        key={`${photo.assetId}-${place}`}
        photo={photo}
        place={place}
        places={everyPlace.map((id) => ({ id, name: nameOf(id, pairs) }))}
        at={list.findIndex((item) => item.assetId === photo.assetId)}
        count={list.length}
        busy={uploader.busy > 0}
        onEdit={(patch) => edit(photo.assetId, patch)}
        onMove={(to) => move(photo.assetId, to)}
        onShift={(step) => {
          const at = list.findIndex((item) => item.assetId === photo.assetId);
          move(photo.assetId, place, list[step < 0 ? at - 1 : at + 2]?.assetId);
          setSaid(`Foto na posição ${at + step + 1} de ${list.length}.`);
        }}
        onReplace={(files) => replace(photo.assetId, files)}
      />
    );
  };

  return (
    <SectionCard
      name="Fotos"
      optional
      note={`Até ${limits.photos.general}, suas ou com permissão. Sem fotos, o site fica só com texto no topo.`}
    >
      {/* E41: what most sets a site apart is the client's own photos. */}
      <Tip>
        <p>{photoTip}</p>
      </Tip>
      <details className="rounded-lg border border-border bg-paper p-4 text-[0.9375rem]">
        <summary className="-my-2.5 cursor-pointer py-2.5 font-semibold">
          Como tirar boas fotos com o celular
        </summary>
        <ul className="mt-3 grid list-disc gap-1.5 pl-5 text-ink-soft">
          <li>Use luz do dia, perto de uma janela ou na porta. Evite o flash.</li>
          <li>Segure o celular deitado para a foto do topo.</li>
          <li>Limpe a lente e arrume o fundo antes de fotografar.</li>
          <li>Boas ideias para o seu negócio: {photoIdeas[family]}.</li>
          <li>Prefira fotos com pelo menos 1200 pixels no lado maior.</li>
        </ul>
      </details>
      {photos.length > 1 && (
        <p className="text-[0.9375rem] text-ink-soft">
          Arraste uma foto <span className="hidden pointer-coarse:inline">pelos pontinhos </span>
          para mudar de lugar, ou abra a foto para ver as opções.
        </p>
      )}

      <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2">
        <Block place="hero" hint="Aparece no topo do site. Prefira uma foto deitada.">
          {places.hero ? tile(places.hero, "hero") : slot("hero", "Enviar foto")}
          {options((place) => place === "hero")}
        </Block>
        {everyPlace.includes("sobre") && (
          <Block
            place="sobre"
            hint="Ao lado da sua história: você, a equipe ou o espaço."
            off={!sections.has("sobre")}
          >
            {places.sobre ? tile(places.sobre, "sobre") : slot("sobre", "Enviar foto")}
            {options((place) => place === "sobre")}
          </Block>
        )}
        {(["galeria", "portfolio"] as const)
          .filter((id) => everyPlace.includes(id))
          .map((id) => (
            <Block
              key={id}
              place={id}
              wide
              hint={
                id === "galeria"
                  ? "Seu espaço, seus produtos e o dia a dia."
                  : "Seus melhores trabalhos. Aparece com pelo menos 3 fotos."
              }
              off={id === "galeria" && !sections.has("galeria")}
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {places[id].map((photo) => tile(photo, id))}
                {slot(id, "Enviar fotos")}
              </div>
              {options((place) => place === id)}
            </Block>
          ))}
        {pages.has("antes-depois") && (
          <Block
            place="antes-depois"
            title="Antes e depois"
            wide
            hint="Duas fotos do mesmo trabalho. Só aparecem os pares completos."
          >
            <ol className="grid gap-4">
              {Array.from({ length: pairs }, (_, index) => {
                const pair = places.pairs[index];
                if (!pair && room <= 0) return null;
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the pair is its position
                  <li key={index} className="grid grid-cols-2 gap-3 sm:max-w-md">
                    {(["antes", "depois"] as const).map((side) => {
                      const id = `${side}:${index}` as const;
                      const photo = pair?.[side];
                      return (
                        <div key={side} className="grid content-start gap-1.5">
                          <span className="text-sm font-semibold">{nameOf(id, pairs)}</span>
                          {photo ? tile(photo, id) : slot(id, "Enviar foto")}
                        </div>
                      );
                    })}
                  </li>
                );
              })}
            </ol>
            {options((place) => place.includes(":"))}
          </Block>
        )}
      </div>

      {room <= 0 && (
        <p className="text-sm text-ink-soft">
          Você chegou ao limite de {limits.photos.general} fotos. Ainda dá para trocar uma por
          outra.
        </p>
      )}
      <UploadStatus busy={uploader.busy} error={uploader.error} />
      <p role="status" className="sr-only">
        {said}
      </p>
    </SectionCard>
  );
}

function Block({
  place,
  title = names[place] ?? place,
  hint,
  wide = false,
  off = false,
  children,
}: {
  place: string;
  title?: string;
  hint: string;
  wide?: boolean;
  /** The part of the site is off: its photos wait. */
  off?: boolean;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      data-place={place}
      className={cn("grid min-w-0 content-start gap-3", wide && "sm:col-span-2")}
    >
      <div className="grid gap-0.5">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        <p className="text-sm text-ink-soft">
          {off ? `${title} está desligada em Páginas: estas fotos não aparecem no site.` : hint}
        </p>
      </div>
      {children}
    </section>
  );
}

function Tile({
  photo,
  place,
  url,
  selected,
  drag,
  onSelect,
  onRemove,
}: {
  photo: PhotoAnswer;
  place: PhotoPlace;
  url?: string;
  selected: boolean;
  drag: ReturnType<typeof usePhotoDrag>;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const name = photo.alt || "sem descrição";
  const dragged = drag.dragging === photo.assetId;
  return (
    // The photo is dragged with the mouse anywhere on it, and by the grip with a finger. The
    // same moves are in its options, for the keyboard.
    <div
      data-drop={place}
      data-photo={photo.assetId}
      onPointerDown={(event) => event.pointerType === "mouse" && drag.start(event, photo.assetId)}
      className={cn(
        "relative aspect-[4/3] min-w-0 rounded-lg bg-table",
        dragged && "pointer-events-none z-20 opacity-90 shadow-lg",
        !dragged && drag.over?.over === photo.assetId && "outline-3 outline-offset-2 outline-leaf",
      )}
    >
      <button
        type="button"
        aria-label={`Opções da foto: ${name}`}
        aria-expanded={selected}
        onClick={() => !drag.justDragged() && onSelect()}
        className={cn(
          "block size-full cursor-grab overflow-hidden rounded-lg border border-border transition-transform duration-150 ease-out outline-none focus-visible:ring-4 focus-visible:ring-leaf/40 active:scale-[0.98]",
          selected && "ring-3 ring-leaf",
        )}
      >
        {url && (
          // biome-ignore lint/performance/noImgElement: a signed address of the person's own file
          <img
            src={url}
            alt={photo.alt || "Foto sem descrição"}
            draggable={false}
            className="size-full object-cover"
          />
        )}
      </button>
      <span
        data-testid={`grip-${photo.assetId}`}
        aria-hidden="true"
        onPointerDown={(event) => event.pointerType !== "mouse" && drag.start(event, photo.assetId)}
        className="absolute top-1 left-1 inline-flex size-9 cursor-grab after:absolute after:-inset-1 touch-none items-center justify-center rounded-full bg-card/90 text-ink shadow-sm"
      >
        <GripVertical className="size-4" />
      </span>
      <button
        type="button"
        onClick={onRemove}
        onPointerDown={(event) => event.stopPropagation()}
        aria-label="Remover a foto"
        className="absolute top-1 right-1 inline-flex size-9 items-center after:absolute after:-inset-1 justify-center rounded-full bg-card/90 text-ink shadow-sm"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
      {!hasConsent(photo) && (
        <span className="absolute inset-x-1 bottom-1 rounded-md bg-card px-2 py-1 text-center text-xs font-semibold text-destructive">
          Falta autorização
        </span>
      )}
    </div>
  );
}

function Slot({
  place,
  label,
  multiple,
  disabled,
  over,
  onFiles,
}: {
  place: PhotoPlace;
  label: string;
  multiple: boolean;
  disabled: boolean;
  over: boolean;
  onFiles: (files: File[]) => void;
}) {
  return (
    <div
      data-drop={place}
      className={cn(
        "flex aspect-[4/3] min-w-0 flex-col gap-1.5 rounded-lg",
        over && "outline-3 outline-offset-2 outline-leaf",
      )}
    >
      <PickFiles
        label={label}
        multiple={multiple}
        disabled={disabled}
        className="flex-1 px-2 text-center"
        onFiles={onFiles}
      />
      <PickFiles camera label="Tirar foto" disabled={disabled} className="px-2" onFiles={onFiles} />
    </div>
  );
}

function Options({
  photo,
  place,
  places,
  at,
  count,
  busy,
  onEdit,
  onMove,
  onShift,
  onReplace,
}: {
  photo: PhotoAnswer;
  place: PhotoPlace;
  places: { id: PhotoPlace; name: string }[];
  at: number;
  count: number;
  busy: boolean;
  onEdit: (patch: Partial<PhotoAnswer>) => void;
  onMove: (place: PhotoPlace) => void;
  onShift: (step: -1 | 1) => void;
  onReplace: (files: File[]) => void;
}) {
  const id = useId();
  // Moving waits for the button: the arrow keys change a closed list one option at a time, and
  // each one would move the photo.
  const [to, setTo] = useState(place);
  const arrow =
    "inline-flex size-12 shrink-0 items-center justify-center rounded-lg border border-input bg-card text-ink disabled:opacity-40";
  return (
    <div data-options className="grid gap-4 rounded-lg border border-border bg-paper p-4">
      <PhotoHint assetId={photo.assetId} />
      <TextField
        label="O que aparece na foto"
        optional
        value={photo.alt}
        maxLength={160}
        hint="Ajuda quem usa leitor de tela. Ex.: Balcão com pães e bolos."
        onChange={(alt) => onEdit({ alt })}
      />
      <div className="grid gap-2">
        <label htmlFor={id} className={labelClass}>
          Lugar no site
        </label>
        <div className="flex gap-2">
          <select
            id={id}
            value={to}
            onChange={(event) => setTo(event.target.value as PhotoPlace)}
            className="h-12 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base text-ink outline-none focus-visible:border-leaf focus-visible:ring-4 focus-visible:ring-leaf/15"
          >
            {places.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
          {to !== place && (
            <Button type="button" className="h-12 shrink-0" onClick={() => onMove(to)}>
              Mover
            </Button>
          )}
          {count > 1 && to === place && (
            <>
              <button
                type="button"
                className={arrow}
                disabled={at === 0}
                aria-label="Mover a foto para trás"
                onClick={() => onShift(-1)}
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                className={arrow}
                disabled={at === count - 1}
                aria-label="Mover a foto para a frente"
                onClick={() => onShift(1)}
              >
                <ArrowRight aria-hidden="true" className="size-4" />
              </button>
            </>
          )}
        </div>
      </div>
      <PeopleFields photo={photo} onChange={onEdit} />
      {/* A before and after is compared: neither side is ever corrected. */}
      {!place.includes(":") && (
        <AdjustField checked={photo.adjust} onChange={(adjust) => onEdit({ adjust })} />
      )}
      <div className="flex flex-wrap gap-2">
        <PickFiles label="Trocar por outra" disabled={busy} onFiles={onReplace} />
        <PickFiles camera label="Tirar outra" disabled={busy} onFiles={onReplace} />
      </div>
    </div>
  );
}
