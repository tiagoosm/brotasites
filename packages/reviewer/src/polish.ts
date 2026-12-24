import { iconPaths } from "@brotasites/schema";
import type { Page } from "@playwright/test";

// E63, the polish checks (docs/ai-and-reviewer.md, "Polish checks"): small defects that make a
// site look generated or careless. The taste regression counts them and the count may only go
// down. They are off in the reviewer: none of them ever holds a client's site.

export const POLISH_CHECKS = [
  /** A food icon on a business that does not sell food. */
  "icon-family",
  /** The tag "Cardápio" on a business that does not sell food. */
  "label-family",
  /** A section's tag says the same as its title. */
  "label-repeats",
  /** A section that only links to its page and names nothing of it. */
  "empty-teaser",
  /** The same sentence in three sections or more. */
  "repeated-text",
  /** A title that does not start where its section's content starts. */
  "title-align",
  /** The closing button centered under a title that is not. */
  "button-align",
  /** A button or a price more than twice as wide as its content. */
  "wide-button",
  /** A button with square corners (under 12 px). */
  "square-button",
  /** The large footer name runs past the screen. */
  "cut-name",
  /** A photo grid with a quarter of its area empty. */
  "gallery-hole",
  /** The header's button breaks in two lines. */
  "header-wrap",
  /** A WhatsApp link that opens an empty conversation. */
  "whatsapp-blank",
  /** Opening hours on the page but not in its structured data. */
  "data-hours",
  /** A WhatsApp number on the page but no phone in its structured data. */
  "data-phone",
  /** A heading that skips a level (h1 to h3). */
  "heading-skip",
] as const;
export type PolishCheck = (typeof POLISH_CHECKS)[number];

export interface PolishIssue {
  check: PolishCheck;
  /** A section id, "header", "footer" or "page". */
  where: string;
}

/** Families that sell food: only they get food icons and the word "Cardápio". */
const FOOD_FAMILIES = new Set(["food"]);
const FOOD_ICONS = ["bread", "cake", "coffee"] as const;
/** The first path of each food icon, how the page's inline SVGs are told apart. */
const foodShapes = FOOD_ICONS.map((name) => /\bd="([^"]+)"/.exec(iconPaths[name])?.[1] ?? "");

/** Reads the checks in the page, at whatever width it is open; each check once per place. */
export async function measurePolish(page: Page, family: string): Promise<PolishIssue[]> {
  const raw = await page.evaluate(
    ({ food, foodShapes }) => {
      const issues = new Set<string>();
      const add = (check: string, where: string) => issues.add(`${check}|${where}`);
      const visible = (el: Element) => {
        if (el.closest(".sr-only, .divider-wrap")) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 1 && rect.height > 1 && getComputedStyle(el).visibility !== "hidden";
      };
      const normal = (el: Element | null) =>
        (el?.textContent ?? "").replace(/\s+/g, " ").trim().replace(/\.$/, "").toLowerCase();
      /** The box of an element's text, not of the element. */
      const textBox = (el: Element) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect();
      };
      const middle = (rect: DOMRect) => rect.left + rect.width / 2;

      const sections = Array.from(document.querySelectorAll("main > section"));
      const sentences = new Map<string, Set<string>>();
      for (const section of sections) {
        const id = section.id || "page";
        if (!food) {
          for (const path of section.querySelectorAll("svg path")) {
            if (foodShapes.includes(path.getAttribute("d") ?? "")) add("icon-family", id);
          }
        }
        for (const el of section.querySelectorAll("p, li, h3, h4")) {
          const copy = el.cloneNode(true) as Element;
          // Words.astro writes a short text twice: once for screen readers, once word by word.
          for (const twin of copy.querySelectorAll("[aria-hidden='true']")) twin.remove();
          const text = normal(copy);
          if (text.length < 8 || el.closest("a, .label, #contato, [aria-hidden='true']")) continue;
          sentences.set(text, (sentences.get(text) ?? new Set()).add(id));
        }

        const head = section.querySelector(".section-head");
        const title = head?.querySelector(".section-title");
        if (!head || !title || !visible(title)) continue;
        const label = normal(head.querySelector(".label"));
        if (label && label === normal(title)) add("label-repeats", id);
        if (!food && label === "cardápio") add("label-family", id);

        const body = Array.from(head.parentElement?.children ?? []).filter(
          (el) => el !== head && el.getAttribute("aria-hidden") !== "true" && visible(el),
        );
        if (section.classList.contains("teaser-section")) {
          const says = body.some((el) => {
            const copy = el.cloneNode(true) as Element;
            for (const link of copy.querySelectorAll("a")) link.remove();
            return normal(copy) !== "";
          });
          if (!says) add("empty-teaser", id);
        }

        const first = body[0]?.getBoundingClientRect();
        const box = title.getBoundingClientRect();
        const words = textBox(title);
        const centered = getComputedStyle(title).textAlign === "center";
        if (!centered && first && Math.abs(box.left - first.left) > 2) add("title-align", id);
        const container = head.parentElement?.getBoundingClientRect();
        const button = section.querySelector(".btn");
        if (id === "cta-final" && container && button && innerWidth >= 900) {
          const off = (rect: DOMRect) => Math.abs(middle(rect) - middle(container));
          if (off(button.getBoundingClientRect()) <= 4 && off(words) > 4) add("button-align", id);
        }
      }
      for (const places of sentences.values()) {
        if (places.size >= 3) add("repeated-text", "page");
      }

      for (const button of document.querySelectorAll("main .btn, main .service-order")) {
        if (innerWidth < 640 || !visible(button)) continue;
        if (button.getBoundingClientRect().width > textBox(button).width * 2 + 48) {
          add("wide-button", button.closest("section")?.id || "page");
        }
      }
      for (const price of document.querySelectorAll(".price-tag")) {
        if (visible(price) && price.getBoundingClientRect().width > textBox(price).width * 2 + 48)
          add("wide-button", price.closest("section")?.id || "page");
      }
      for (const button of document.querySelectorAll(
        ".btn, .service-order, .contact-button, .b-door:first-child",
      )) {
        if (visible(button) && Number.parseFloat(getComputedStyle(button).borderRadius) < 12)
          add("square-button", button.closest("section")?.id || "page");
      }
      const name = document.querySelector(".footer-giant");
      if (name && visible(name) && textBox(name).right > document.documentElement.clientWidth + 1)
        add("cut-name", "footer");

      for (const list of document.querySelectorAll(".b-gallery, .mosaic, .grid-photos")) {
        const area = list.getBoundingClientRect();
        const filled = Array.from(list.children).reduce((sum, el) => {
          const rect = el.getBoundingClientRect();
          return sum + rect.width * rect.height;
        }, 0);
        if (visible(list) && filled < area.width * area.height * 0.75)
          add("gallery-hole", "galeria");
      }

      const call = document.querySelector(".header-cta");
      if (call && visible(call)) {
        const line = Number.parseFloat(getComputedStyle(call).fontSize) * 1.9;
        if (textBox(call).height > line) add("header-wrap", "header");
      }

      for (const link of document.querySelectorAll('a[href^="https://wa.me/"]')) {
        if (!link.getAttribute("href")?.includes("?text=")) {
          const place = link.closest("section, footer, header");
          add("whatsapp-blank", place?.id || place?.tagName.toLowerCase() || "page");
        }
      }

      const data = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
        .map((el) => el.textContent ?? "")
        .join(" ");
      if (/"@type":\s*"PostalAddress"|"@type":\s*"LocalBusiness"/.test(data)) {
        const week = document.querySelector("[data-week]")?.getAttribute("data-week") ?? "";
        if (/\d/.test(week) && !data.includes("openingHours")) add("data-hours", "page");
        if (document.querySelector('a[href^="https://wa.me/"]') && !data.includes("telephone"))
          add("data-phone", "page");
      }

      let level = 0;
      for (const heading of document.querySelectorAll("main :is(h1, h2, h3, h4, h5, h6)")) {
        const now = Number(heading.tagName[1]);
        if (level > 0 && now > level + 1) add("heading-skip", "page");
        level = now;
      }
      return Array.from(issues);
    },
    { food: FOOD_FAMILIES.has(family), foodShapes },
  );
  return raw.map((entry) => {
    const [check, where] = entry.split("|") as [PolishCheck, string];
    return { check, where };
  });
}
