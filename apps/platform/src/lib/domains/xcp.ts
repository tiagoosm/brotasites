import { createHash } from "node:crypto";

// OpenSRS's XCP messages (E51, the .com.br registrar), written against the official PHP toolkit
// (github.com/OpenSRS/osrs-toolkit-php, read on 2026-12-01; the API docs site did not answer):
// - opensrs/Ops.php: an OPS_envelope with header {version "XML:0.1", msg_id, msg_type
//   "standard"} and body/data_block, whose values are <dt_assoc> (maps), <dt_array> (lists) and
//   <item key="..."> entries; plain values are text.
// - opensrs/Base.php: POST / over HTTPS (port 55443), Content-Type text/xml, X-Username (the
//   reseller) and X-Signature = md5(md5(xml + key) + key).
// No XML library: the format is small and closed, and the parser below reads only it.

export type XcpValue = string | XcpValue[] | { [key: string]: XcpValue };

const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const unescapeXml = (text: string) =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

function encodeValue(value: XcpValue): string {
  if (typeof value === "string") return escapeXml(value);
  if (Array.isArray(value)) {
    return `<dt_array>${value
      .map((item, index) => `<item key="${index}">${encodeValue(item)}</item>`)
      .join("")}</dt_array>`;
  }
  return `<dt_assoc>${Object.entries(value)
    .map(([key, item]) => `<item key="${escapeXml(key)}">${encodeValue(item)}</item>`)
    .join("")}</dt_assoc>`;
}

/** The request: protocol XCP, an action on an object, with its attributes. */
export function encodeXcp(
  action: string,
  object: string,
  attributes: { [key: string]: XcpValue },
  msgId = String(Date.now()),
): string {
  const body = encodeValue({
    protocol: "XCP",
    action: action.toUpperCase(),
    object: object.toUpperCase(),
    attributes,
  });
  return (
    `<?xml version='1.0' encoding='UTF-8' standalone='no' ?>` +
    `<!DOCTYPE OPS_envelope SYSTEM 'ops.dtd'>` +
    `<OPS_envelope><header><version>XML:0.1</version><msg_id>${escapeXml(msgId)}</msg_id>` +
    `<msg_type>standard</msg_type></header><body><data_block>${body}</data_block></body></OPS_envelope>`
  );
}

/** md5(md5(xml + key) + key), as the toolkit signs. */
export function signXcp(xml: string, key: string): string {
  const md5 = (text: string) => createHash("md5").update(text, "utf8").digest("hex");
  return md5(md5(xml + key) + key);
}

type Token =
  | { kind: "open"; tag: string; key?: string }
  | { kind: "close"; tag: string }
  | { kind: "empty"; tag: string; key?: string }
  | { kind: "text"; text: string };

function tokenize(xml: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /<(\/?)([a-zA-Z_]+)([^>]*?)(\/?)>|([^<]+)/g;
  for (const match of xml.matchAll(pattern)) {
    if (match[5] !== undefined) {
      tokens.push({ kind: "text", text: match[5] });
      continue;
    }
    const tag = match[2] as string;
    const key = /key\s*=\s*["']([^"']*)["']/.exec(match[3] ?? "")?.[1];
    if (match[1]) tokens.push({ kind: "close", tag });
    else if (match[4]) tokens.push({ kind: "empty", tag, key: key && unescapeXml(key) });
    else tokens.push({ kind: "open", tag, key: key && unescapeXml(key) });
  }
  return tokens;
}

/** Reads the data_block of an answer into plain values. Throws on anything else. */
export function decodeXcp(xml: string): { [key: string]: XcpValue } {
  const start = xml.indexOf("<data_block>");
  const end = xml.lastIndexOf("</data_block>");
  if (start < 0 || end < 0) throw new Error("xcp: no data_block");
  const tokens = tokenize(xml.slice(start + "<data_block>".length, end));
  let at = 0;
  const skipBlank = () => {
    while (tokens[at]?.kind === "text" && !(tokens[at] as { text: string }).text.trim()) at += 1;
  };

  function readContainer(tag: "dt_assoc" | "dt_array"): XcpValue {
    const map: { [key: string]: XcpValue } = {};
    const list: XcpValue[] = [];
    for (;;) {
      skipBlank();
      const token = tokens[at];
      if (!token) throw new Error("xcp: unclosed");
      if (token.kind === "close" && token.tag === tag) {
        at += 1;
        return tag === "dt_assoc" ? map : list;
      }
      if (token.kind === "empty" && token.tag === "item") {
        at += 1;
        if (tag === "dt_assoc") map[token.key ?? ""] = "";
        else list.push("");
        continue;
      }
      if (token.kind !== "open" || token.tag !== "item") throw new Error("xcp: bad item");
      at += 1;
      const value = readValue();
      skipBlank();
      const close = tokens[at];
      if (close?.kind !== "close" || close.tag !== "item") throw new Error("xcp: bad item end");
      at += 1;
      if (tag === "dt_assoc") map[token.key ?? ""] = value;
      else list.push(value);
    }
  }

  function readValue(): XcpValue {
    let text = "";
    for (;;) {
      const token = tokens[at];
      if (!token) throw new Error("xcp: unclosed value");
      if (token.kind === "text") {
        text += token.text;
        at += 1;
        continue;
      }
      if (token.kind === "open" && (token.tag === "dt_assoc" || token.tag === "dt_array")) {
        at += 1;
        return readContainer(token.tag);
      }
      if (token.kind === "empty" && (token.tag === "dt_assoc" || token.tag === "dt_array")) {
        at += 1;
        return token.tag === "dt_assoc" ? {} : [];
      }
      return unescapeXml(text.trim());
    }
  }

  skipBlank();
  const value = readValue();
  if (typeof value !== "object" || Array.isArray(value)) throw new Error("xcp: not a map");
  return value;
}
