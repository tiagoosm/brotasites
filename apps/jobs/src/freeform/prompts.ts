import { copyInputFrom, productSkills, skillsText } from "@brotasites/ai";
import { fonts } from "@brotasites/catalog";
import {
  CONTRACT,
  type Content,
  contentOf,
  type DrawnPage,
  PARTS,
  type Part,
  type Problem,
} from "@brotasites/freeform";
import type { Subject } from "./businesses.js";

// The messages of the prototype (E64, step 6). The contract is the same in the three arms; only
// where the craft comes from changes.

export const ARMS = ["sem-skills", "skills-api", "skills-texto"] as const;
export type Arm = (typeof ARMS)[number];

export function systemFor(arm: Arm): string {
  if (arm === "sem-skills") return CONTRACT;
  if (arm === "skills-texto") {
    return `${CONTRACT}\n\n# Craft\nHow we work. Where it differs from the rules above, the rules above win.\n\n${skillsText()}`;
  }
  const names = productSkills().map((skill) => skill.name);
  return `${CONTRACT}\n\n# Craft\nYou have skills that say how we work: ${names.join(", ")}. Read all of them once, before the first drawing. Where they differ from the rules above, the rules above win. Use the code tool only to read them. The page goes in your answer, never in a file.`;
}

/** The slots and what is in them, without the parts that do not apply to this page. */
export function dataFor(prepared: Subject, page?: string): Content {
  return contentOf(prepared.config, {
    photos: prepared.photos,
    texts: {},
    ...(page ? { page } : {}),
  });
}

const delimited = (value: unknown) =>
  `<business_data>\n${JSON.stringify(value, null, 1).replaceAll("</", "<\\/")}\n</business_data>`;

const fontList = () =>
  fonts
    .map((font) => {
      const weights = [...new Set(font.files.map((file) => file.weight))].join(", ");
      const italic = font.files.some((file) => file.style === "italic");
      return `${font.id} (${font.name}, ${font.category}, ${weights}${italic ? ", italic" : ""})`;
    })
    .join("\n");

function brief(prepared: Subject): string {
  const { config, links } = prepared;
  const { brandColors, feelings } = config.brand;
  return [
    `Trade: ${config.business.category} (${config.business.family}).`,
    brandColors.length > 0
      ? `Colors the client chose, in order: ${brandColors.join(", ")}.`
      : "The client chose no color.",
    feelings.length > 0 ? `The client wants people to feel: ${feelings.join(", ")}.` : "",
    config.brand.logoAsset ? "" : "There is no logo: the name is set in type.",
    prepared.captions
      ? `Images attached, in order:\n${prepared.captions.map((text, at) => `${at + 1}. ${text}`).join("\n")}`
      : prepared.photos.size > 0
        ? `The ${prepared.photos.size} photos attached are photos.0 to photos.${prepared.photos.size - 1}, in order.`
        : "There are no photos. The page is made of type, color and space.",
    `Links that exist: ${Object.keys(links).join(", ")}.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function samplesPrompt(prepared: Subject): string {
  return `Draw three samples for this business, one for each direction. A sample is the header, the first screen and one more section, exactly as they will be on the site: the client chooses by it, and what they chose stays.

${brief(prepared)}

Directions, one block each, with these names:
- fiel-a-marca: the client's colors exactly, each one in the tokens.
- evolucao: the same hue as the client's first color, at most 15 degrees away, in other tones.
- contraste: an inverted page, with at least one of the client's colors exact and visible.
They differ in structure and type, not only in color.

Fonts you can use, by id:
${fontList()}

${delimited(dataFor(prepared))}

Parts for each direction: sentence, tokens, texts, css, header, main. In main: <section id="abertura"> and one more section, the one that best shows how the rest of the page will feel.`;
}

/** What the client said about the round before (E41), and what the page must not look like again. */
export interface Redo {
  notes: string[];
  previous: string[];
}

export function redoPrompt({ notes, previous }: Redo): string {
  if (notes.length === 0 && previous.length === 0) return "";
  return `

The client saw other samples before and asked for new ones.${
    notes.length > 0 ? ` What they said:\n${delimited(notes)}` : ""
  }${
    previous.length > 0
      ? `\nWhat those were, in a sentence each. Draw something clearly different in structure, type and rhythm:\n${previous.map((text) => `- ${text}`).join("\n")}`
      : ""
  }`;
}

const showPage = (page: DrawnPage, parts: readonly Part[] = PARTS) =>
  parts
    .map((part) => {
      const value = page[part];
      return `--- ${part}\n${typeof value === "string" ? value : JSON.stringify(value)}`;
    })
    .join("\n");

export function homePrompt(direction: string, sample: DrawnPage): string {
  return `The client chose ${direction}. This is the sample as it stands after our checks:

=== ${direction}
${showPage(sample, ["texts", "css", "header", "main"])}

Now finish the home page. The header and the two sections above stay exactly as they are; write what comes after them and the footer. Show everything the data has that is not on the page yet: services, highlights, steps, about, values, numbers, questions, testimonials, hours, address, contact, and each list in \`more\` (\`more.promocoes.title\`, \`more.promocoes.groups\`). A page listed in \`pages\` gets a short invitation with a link, not its whole content. Give each section its own shape.

Answer with one block, === home, with these parts: texts (new keys only), css (only what is new, with new class names, so nothing above changes), main (only the new sections) and footer.`;
}

/** The home page in a conversation of its own: what the first one knew comes again. */
export const finishPrompt = (prepared: Subject, direction: string, sample: DrawnPage) =>
  `${brief(prepared)}

${delimited(dataFor(prepared))}

${homePrompt(direction, sample)}`;

/** Only the sentences again, after the client told more about the business. */
export function textsPrompt(prepared: Subject, page: DrawnPage, notes: readonly string[]): string {
  return `The owner of this business changed what they told us. The page stays as it is; only our own sentences may change.

${brief(prepared)}

${delimited(dataFor(prepared))}

=== home
${showPage(page, ["texts", "header", "main", "footer"])}
${notes.length > 0 ? `\nWhat was asked:\n${delimited(notes)}\n` : ""}
Write again the sentences that are no longer true, or that the new information makes better. Keep each one about as long as it was. Answer with one block, === home, with one part: texts, holding only the keys you changed.`;
}

export function innerPrompt(prepared: Subject, home: DrawnPage, page: string): string {
  return `The home page of this business is ready. Draw the inner page "${page}" in the same style: a visitor who arrives from the home page must feel in the same place.

${brief(prepared)}

This is the home page:
=== home
${showPage(home, ["sentence", "tokens", "texts", "css", "header", "main", "footer"])}

${delimited(dataFor(prepared, page))}

The page's own content is under \`page\`: title, intro, and whichever of these has something: text (paragraphs), groups of items, photos, values, numbers, areas. An empty one may be filled by the client later: put it in the page too, inside a \`data-if\`. When there are several groups, set them apart so a visitor finds the drinks without reading the burgers. The header and the footer come from the home page. Answer with one block, === ${page}, with these parts: texts (new keys only), css (only what is new, with new class names) and main, with its first section id="abertura" and the only h1. Show every item.`;
}

export function fixPrompt(
  prepared: Subject,
  page: DrawnPage,
  problems: readonly string[],
  options: { first: boolean; page?: string },
): string {
  const found = problems.map((item) => `- ${item}`).join("\n");
  return options.first
    ? `This page was measured in a real browser and has problems:

=== pagina
${showPage(page)}

${delimited(dataFor(prepared, options.page))}

Problems:
${found}

Fix the cause of each one and change nothing else: what already works is measured again. Never hide or remove content to make a problem go away. Answer with one block, === pagina, holding only the parts you changed, each one whole.`
    : `Measured again. Still wrong:
${found}

Answer again with === pagina and only the parts you change, each one whole.`;
}

/** Filter problems as the model reads them. */
export const problemText = (item: Problem) => `${item.kind}: ${item.detail}`;

/** What the fact check may accept: the client's own answers. */
export const factInput = (prepared: Subject) => copyInputFrom(prepared.config);
