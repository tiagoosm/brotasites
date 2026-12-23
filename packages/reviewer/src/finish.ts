import type { Page } from "@playwright/test";

// E57 PR 5, the finish rubric (docs/ai-and-reviewer.md, "Finish rubric"). Each section after the
// hero is measured at each width: five checks, one point each, at least 1; text boxes that run
// into each other cap it at 2. Every section variant must reach FINISH_MIN.

export const FINISH_CHECKS = ["identity", "hierarchy", "piece", "space", "edge"] as const;
export type FinishCheck = (typeof FINISH_CHECKS)[number];

export interface SectionFinish {
  /** The section's id (`servicos`, `faq`, ...). */
  id: string;
  score: number;
  missing: FinishCheck[];
  overlap: boolean;
  /** A short section that links to its own page (E56 hybrid rule), not a catalog variant. */
  teaser?: boolean;
}

export const FINISH_MIN = 4;
/** The title is at least this many times the body size. */
export const FINISH_TITLE_RATIO = 1.5;
/** Space above and below the content, together (px): phone, computer. */
export const FINISH_SPACE_PHONE = 64;
export const FINISH_SPACE_DESKTOP = 96;
/** Widths up to this one count as the phone. */
export const FINISH_PHONE_MAX = 480;
/** Two text boxes overlap when they share more than this many px both ways. */
export const FINISH_OVERLAP_PX = 4;

export function finishScore(passed: readonly FinishCheck[], overlap: boolean): number {
  const score = Math.max(1, new Set(passed).size);
  return overlap ? Math.min(score, 2) : score;
}

interface Raw {
  id: string;
  passed: FinishCheck[];
  overlap: boolean;
  teaser: boolean;
}

/** Reads the checks in the page; `bodyPx` is the page's body size (PageMetrics.bodyPx). */
export async function measureSections(page: Page, bodyPx: number): Promise<SectionFinish[]> {
  const raw: Raw[] = await page.evaluate(
    ({ bodyPx, ratio, spacePhone, spaceDesktop, phoneMax, overlapPx }) => {
      // Shown on screen at all (decoration included): pieces may be aria-hidden.
      const shown = (el: Element) => {
        if (el.closest(".divider-wrap, .sr-only")) return false;
        const style = getComputedStyle(el);
        if (style.visibility === "hidden" || style.display === "none") return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 1 && rect.height > 1;
      };
      // Content a reader meets: decoration (aria-hidden) left out.
      const visible = (el: Element) => {
        if (el.closest("[aria-hidden='true'], .divider-wrap, .sr-only")) return false;
        // The answer of a closed <details> keeps a box under its summary but is not shown.
        if (el.closest("details:not([open])") && !el.closest("summary")) return false;
        const style = getComputedStyle(el);
        if (style.visibility === "hidden" || style.display === "none") return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 1 && rect.height > 1;
      };
      const background = (el: Element | null): string => {
        for (let node = el; node; node = node.parentElement) {
          const color = getComputedStyle(node).backgroundColor;
          const image = getComputedStyle(node).backgroundImage;
          if (image && image !== "none") return `${color}|${image}`;
          if (color && color !== "transparent" && color !== "rgba(0, 0, 0, 0)") return color;
        }
        return "rgb(255, 255, 255)";
      };
      const phone = innerWidth <= phoneMax;
      // A slight tilt is decoration: measured without it, a rotated card's text does not grow
      // into its neighbor. Rotation never moves the layout, so nothing else changes.
      const straight = document.createElement("style");
      straight.textContent = "main * { rotate: none !important; }";
      document.head.append(straight);
      const topLevel = Array.from(document.querySelectorAll("main section[id]")).filter(
        (section) => !section.parentElement?.closest("main section"),
      );
      const sections = topLevel.filter((section) => section.id !== "abertura");
      const textSelector =
        "p, h1, h2, h3, h4, li, dt, dd, blockquote, figcaption, a, button, summary, [data-piece]";
      try {
        return sections.map((section) => {
          const passed: string[] = [];
          const own = section.getBoundingClientRect();
          const ownBackground = background(section);

          const title = section.querySelector(".section-title") ?? section.querySelector("h2, h1");
          const label = Array.from(section.querySelectorAll(".label")).find(
            (el) => visible(el) && (el.textContent ?? "").trim().length > 0,
          );
          if (title && label) passed.push("identity");
          // E60: a fitted title's text may be drawn smaller than its heading asks for.
          const drawn = title?.querySelector(".title-fit") ?? title;
          if (drawn && Number.parseFloat(getComputedStyle(drawn).fontSize) >= bodyPx * ratio) {
            passed.push("hierarchy");
          }

          const pieces = Array.from(section.querySelectorAll("*")).some((el) => {
            if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") return false;
            if (!shown(el)) return false;
            if (el instanceof HTMLImageElement) return el.complete && el.naturalWidth > 0;
            if (el.tagName.toLowerCase() === "svg") return el.getBoundingClientRect().width >= 12;
            if (el.hasAttribute("data-piece")) return true;
            const rect = el.getBoundingClientRect();
            if (rect.width < 40 || rect.height < 40) return false;
            const style = getComputedStyle(el);
            if (style.boxShadow && style.boxShadow !== "none") return true;
            const color = style.backgroundColor;
            const painted =
              (color && color !== "transparent" && color !== "rgba(0, 0, 0, 0)") ||
              style.backgroundImage !== "none";
            return painted && background(el) !== ownBackground;
          });
          // A loaded image counts even when the decorated frame is aria-hidden.
          const anyImage = Array.from(section.querySelectorAll("img")).some(
            (img) => img.complete && img.naturalWidth > 0 && img.getBoundingClientRect().width > 1,
          );
          if (pieces || anyImage) passed.push("piece");

          const content = Array.from(section.querySelectorAll(`${textSelector}, img`)).filter(
            visible,
          );
          if (content.length > 0) {
            const top = Math.min(...content.map((el) => el.getBoundingClientRect().top));
            const bottom = Math.max(...content.map((el) => el.getBoundingClientRect().bottom));
            const space = top - own.top + (own.bottom - bottom);
            if (space >= (phone ? spacePhone : spaceDesktop)) passed.push("space");
          }

          // The section before, the opening included.
          const previous = topLevel[topLevel.indexOf(section) - 1];
          const before = previous ? background(previous) : background(document.body);
          if (
            before !== ownBackground ||
            section.querySelector(".divider-wrap") ||
            section.classList.contains("has-pattern")
          ) {
            passed.push("edge");
          }

          const texts = Array.from(section.querySelectorAll(textSelector)).filter(visible);
          let overlap = false;
          for (let a = 0; a < texts.length && !overlap; a++) {
            const first = texts[a] as Element;
            const one = first.getBoundingClientRect();
            for (let b = a + 1; b < texts.length; b++) {
              const second = texts[b] as Element;
              if (first.contains(second) || second.contains(first)) continue;
              const two = second.getBoundingClientRect();
              const x = Math.min(one.right, two.right) - Math.max(one.left, two.left);
              const y = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top);
              if (x > overlapPx && y > overlapPx) {
                overlap = true;
                break;
              }
            }
          }
          return {
            id: section.id,
            passed: passed as never,
            overlap,
            teaser: section.classList.contains("teaser-section"),
          };
        });
      } finally {
        straight.remove();
      }
    },
    {
      bodyPx,
      ratio: FINISH_TITLE_RATIO,
      spacePhone: FINISH_SPACE_PHONE,
      spaceDesktop: FINISH_SPACE_DESKTOP,
      phoneMax: FINISH_PHONE_MAX,
      overlapPx: FINISH_OVERLAP_PX,
    },
  );
  return raw.map(({ id, passed, overlap, teaser }) => ({
    id,
    score: finishScore(passed, overlap),
    missing: FINISH_CHECKS.filter((check) => !passed.includes(check)),
    overlap,
    ...(teaser ? { teaser: true } : {}),
  }));
}
