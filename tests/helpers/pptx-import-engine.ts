/* Runs the PowerPoint import of the Presentation Studio (kit/engine/27-pptx-import.js) in Node: the engine files it
   needs (strings, utilities, icon words) in one VM context, with an XML DOMParser and Node's streams, and pictures
   reduced to a placeholder data URL. The dialog part of the file is not used here. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { Script, createContext } from "node:vm";
import { DOMParser } from "./xml-dom";

const ENGINE = path.join(process.cwd(), "src/lib/presentation-studio/kit/engine");
const ICONS = JSON.parse(readFileSync(path.join(process.cwd(), "src/lib/presentation-studio/kit/icons.json"), "utf8"));

export type PptLayout = { layout: string; score: number; why: string; coverage?: number };
export type PptModel = {
  index: number;
  hidden: boolean;
  title: string;
  notes: string;
  rank: PptLayout[];
  A: Record<string, unknown> & { title: string };
  table: string[][] | null;
  pictures: { data: string; chrome?: boolean }[];
};
export type PptSlide = Record<string, unknown> & { layout: string; notes?: string };
export type PptImport = {
  parsePptx: (buffer: ArrayBuffer) => Promise<PptModel[]>;
  convertPptSlide: (
    model: PptModel,
    layout: string,
  ) => { slide: PptSlide; assets: Record<string, string>; more?: PptSlide[]; moved?: number };
  PPT_TARGETS: string[];
};

export function loadPptxImport(): PptImport {
  const context = createContext({
    DOMParser,
    Blob,
    Response,
    DecompressionStream,
    TextDecoder,
    TextEncoder,
    crypto,
    console,
    BRAND: { name: "Musterfirma" },
    BRAND_NAME: "Musterfirma",
    KIT_DATA: { icons: ICONS },
    ICON_PATHS: ICONS.paths,
    imageToDataUrl: async () => "data:image/png;base64,iVBORw0KGgo=",
  });
  const run = (code: string, filename: string) => new Script(code, { filename }).runInContext(context);
  for (const file of ["00-strings.js", "01-utils.js", "06-multilingual.js", "24-icons.js"])
    run(readFileSync(path.join(ENGINE, file), "utf8"), file);
  run("const T = (de, en) => (UI_LANG === 'en' ? en : de);", "T.js");
  run(readFileSync(path.join(ENGINE, "27-pptx-import.js"), "utf8"), "27-pptx-import.js");
  const api = run("({ parsePptx, convertPptSlide, PPT_TARGETS })", "exports.js") as PptImport;
  // Results as plain data of this realm, so that deepEqual compares values and not prototypes of the VM context.
  return {
    parsePptx: api.parsePptx,
    convertPptSlide: (model, layout) => JSON.parse(JSON.stringify(api.convertPptSlide(model, layout))),
    PPT_TARGETS: [...api.PPT_TARGETS],
  };
}
