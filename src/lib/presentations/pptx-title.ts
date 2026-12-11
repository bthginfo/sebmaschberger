import { unzipSync, strFromU8 } from "fflate";

/* The title a PowerPoint file brings along, read in the browser without parsing the whole deck: the title of the first
   slide, otherwise the document title (docProps/core.xml) unless it is a program default, otherwise ''. */

const GENERIC =
  /^(?:powerpoint[- ]?(?:pr[äa]sentation|presentation)|pr[äa]sentation\s*\d*|presentation\s*\d*|office[- ]design|office theme|folie \d+|slide \d+|titel|title|ohne titel|untitled)$/i;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, code: string) =>
    code[0] === "#"
      ? String.fromCodePoint(code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1)))
      : (ENTITIES[code] ?? match),
  );
const clean = (text: string) => decode(text).replace(/\s+/g, " ").trim().slice(0, 140);
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "";

/** Title of the first slide (title placeholder), or of the document. */
export function pptxTitleFromZip(bytes: Uint8Array): string {
  const read = (names: string[]) => {
    const wanted = new Set(names);
    const files = unzipSync(bytes, { filter: file => wanted.has(file.name) });
    return (name: string) => (files[name] ? strFromU8(files[name]) : "");
  };
  const meta = read(["docProps/core.xml", "ppt/presentation.xml", "ppt/_rels/presentation.xml.rels"]);
  const firstId = /<p:sldId\b[^>]*>/.exec(meta("ppt/presentation.xml"))?.[0];
  const rel =
    firstId &&
    [...meta("ppt/_rels/presentation.xml.rels").matchAll(/<Relationship\b[^>]*>/g)]
      .map(match => match[0])
      .find(tag => attr(tag, "Id") === attr(firstId, "r:id"));
  const target = rel ? attr(rel, "Target").replace(/^\/?(?:ppt\/)?/, "ppt/") : "";
  if (target) {
    const slide = read([target])(target);
    for (const shape of slide.match(/<p:sp\b[^>]*>[\s\S]*?<\/p:sp>/g) ?? []) {
      if (!/<p:ph\b[^>]*type="(?:title|ctrTitle)"/.test(shape)) continue;
      const text = clean(
        (shape.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/g) ?? [])
          .map(p => [...p.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map(m => m[1]).join(""))
          .join(" "),
      );
      if (text) return text;
    }
  }
  const title = clean(/<dc:title>([\s\S]*?)<\/dc:title>/.exec(meta("docProps/core.xml"))?.[1] ?? "");
  return title && !GENERIC.test(title) ? title : "";
}

/** Same for a chosen file; '' when the file cannot be read. */
export async function pptxTitle(file: Blob): Promise<string> {
  try {
    return pptxTitleFromZip(new Uint8Array(await file.arrayBuffer()));
  } catch {
    return "";
  }
}
