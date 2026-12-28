"use client";

import { itemPhotos, type PhotoAnswer } from "@brotasites/schema/v1.2";
import { useEffect, useRef } from "react";
import { limits } from "@/config/limits";
import { useForm12 } from "@/lib/form-store";
import { ITEM_MAX_SIDE } from "@/lib/photos";
import {
  AdjustField,
  discardAsset,
  PhotoHint,
  PickFiles,
  Thumb,
  UploadStatus,
  useAssetUrls,
  useUploader,
} from "./asset-upload";
import { labelClass, OptionalBadge } from "./fields";
import { PeopleFields } from "./people-fields";

type ItemPhotoAnswer = Omit<PhotoAnswer, "use" | "pair">;

/** E59: the optional photo of one item (a product, a service, a person). */
export function ItemPhoto({
  photo,
  person = false,
  onChange,
}: {
  photo: ItemPhotoAnswer | undefined;
  /** Someone on the team: the photo always needs that person's consent. */
  person?: boolean;
  onChange: (photo: ItemPhotoAnswer | undefined) => void;
}) {
  const { draft } = useForm12();
  const uploader = useUploader("image", ITEM_MAX_SIDE);
  const [urls, remember] = useAssetUrls([photo?.assetId]);
  // An upload may end after the client typed elsewhere, or after the row was removed.
  const latest = useRef<typeof onChange | null>(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  useEffect(
    () => () => {
      latest.current = null;
    },
    [],
  );
  const box = useRef<HTMLDivElement>(null);
  const full = itemPhotos(draft.content).length >= limits.photos.items;
  const send = (files: File[]) =>
    void uploader.upload(files.slice(0, 1), (assetId, url) => {
      if (!latest.current) return discardAsset(assetId);
      remember(assetId, url);
      latest.current({ assetId, alt: "", adjust: true, ...(person ? { showsPeople: true } : {}) });
    });

  return (
    <div ref={box} className="grid gap-2">
      <span className={labelClass}>
        Foto <OptionalBadge />
      </span>
      {photo ? (
        <div className="grid items-start gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <Thumb
            wide
            url={urls[photo.assetId]}
            alt="Foto enviada"
            removeLabel="Remover a foto"
            onRemove={() => {
              discardAsset(photo.assetId);
              onChange(undefined);
              requestAnimationFrame(() => box.current?.querySelector("input")?.focus());
            }}
          />
          <div className="grid gap-2">
            <PhotoHint assetId={photo.assetId} />
            <PeopleFields
              photo={photo}
              person={person}
              onChange={(patch) => onChange({ ...photo, ...patch })}
            />
            <AdjustField
              checked={photo.adjust}
              onChange={(adjust) => onChange({ ...photo, adjust })}
            />
          </div>
        </div>
      ) : full ? (
        <p className="text-sm text-ink-soft">
          Você chegou ao limite de {limits.photos.items} fotos nos itens.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <PickFiles label="Enviar foto" disabled={uploader.busy > 0} onFiles={send} />
          <PickFiles camera label="Tirar foto" disabled={uploader.busy > 0} onFiles={send} />
        </div>
      )}
      <UploadStatus busy={uploader.busy} error={uploader.error} />
    </div>
  );
}
