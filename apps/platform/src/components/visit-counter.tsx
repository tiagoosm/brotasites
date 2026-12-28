"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { pageOf } from "@/lib/visits";

// Tells our own server that a page was opened (panel step 4): the page, the address of the site
// the person came from and the link's utm labels. No cookie, nothing stored on the device.

/** The page counted last, so a re-render or React's double effect does not count it twice. */
let last: string | null = null;

export function VisitCounter() {
  const path = usePathname();
  useEffect(() => {
    // Automated browsers are not visits.
    if (navigator.webdriver || path === last || !pageOf(path)) return;
    const first = last === null;
    last = path;
    const link = new URLSearchParams(first ? window.location.search : "");
    let from = "";
    try {
      from = first && document.referrer ? new URL(document.referrer).origin : "";
    } catch {}
    void fetch("/api/visita", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pagina: path,
        de: from,
        origem: link.get("utm_source")?.slice(0, 100) ?? null,
        campanha: link.get("utm_campaign")?.slice(0, 100) ?? null,
      }),
      keepalive: true,
    }).catch(() => {});
  }, [path]);
  return null;
}
