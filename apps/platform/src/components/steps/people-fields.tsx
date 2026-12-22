"use client";

import type { PhotoAnswer } from "@brotasites/schema/v1.2";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Confirm } from "./fields";

type People = Pick<PhotoAnswer, "showsPeople" | "peopleConsent" | "showsMinor" | "minorConsent">;

/** A person (or a minor) in the photo without the consent it needs: the site cannot show it. */
export const missingConsent = (photo: People, person = false) =>
  ((person || photo.showsPeople) && !photo.peopleConsent) ||
  (photo.showsMinor && !photo.minorConsent);

/** The confirmations about the people in a photo, folded until one is missing. */
export function PeopleFields({
  photo,
  person = false,
  onChange,
}: {
  photo: People;
  /** A photo of someone on the team always shows a person. */
  person?: boolean;
  onChange: (patch: People) => void;
}) {
  const missing = missingConsent(photo, person);
  const [open, setOpen] = useState(Boolean(missing));
  const status = missing
    ? "Falta autorização"
    : person || photo.showsPeople || photo.showsMinor
      ? "Autorizado"
      : null;
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group rounded-lg border border-border bg-card px-4"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-2 text-[0.9375rem] font-semibold [&::-webkit-details-marker]:hidden">
        <span>Pessoas na foto</span>
        {status && (
          <span className={missing ? "text-sm text-destructive" : "text-sm text-ink-soft"}>
            {status}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className="ml-auto size-4 shrink-0 text-ink-soft transition-transform duration-150 ease-out group-open:rotate-180"
        />
      </summary>
      <div className="grid gap-1 pb-3">
        {!person && (
          <Confirm
            checked={photo.showsPeople === true}
            onChange={(showsPeople) => onChange({ showsPeople })}
          >
            Aparecem pessoas nesta foto
          </Confirm>
        )}
        {(person || photo.showsPeople) && (
          <Confirm
            checked={photo.peopleConsent === true}
            onChange={(peopleConsent) => onChange({ peopleConsent })}
          >
            {person
              ? "Essa pessoa autorizou o uso da foto."
              : "As pessoas da foto autorizaram o uso da imagem."}
          </Confirm>
        )}
        <Confirm
          checked={photo.showsMinor === true}
          onChange={(showsMinor) => onChange({ showsMinor })}
        >
          Aparece alguma criança ou adolescente
        </Confirm>
        {photo.showsMinor && (
          <Confirm
            checked={photo.minorConsent === true}
            onChange={(minorConsent) => onChange({ minorConsent })}
          >
            Os pais ou responsáveis autorizaram o uso da foto.
          </Confirm>
        )}
      </div>
    </details>
  );
}
