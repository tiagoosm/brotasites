"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

// An unexpected error in the team panel, in the team's words.
export default function PanelError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto grid max-w-md content-center gap-4 px-5 py-20">
      <h1 className="font-display text-[2.25rem] leading-[1.08]">O painel não abriu</h1>
      <p className="text-[1.0625rem] text-ink-soft">Tente de novo. Nada foi alterado.</p>
      <div className="flex flex-wrap items-center gap-x-7 gap-y-4 pt-2">
        <Button type="button" size="lg" onClick={() => retry()}>
          Tentar de novo
        </Button>
        <Link
          href="/admin"
          className="touch-target text-[0.9375rem] font-semibold text-leaf-deep underline underline-offset-4"
        >
          Ir para Hoje
        </Link>
      </div>
    </main>
  );
}
