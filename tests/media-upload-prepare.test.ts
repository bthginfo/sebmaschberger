import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {
  MEDIA_MAX_EDGE,
  MEDIA_PREPARED_LIMIT,
  MEDIA_SOURCE_LIMIT,
  MEDIA_UPLOAD_ACCEPT,
  MEDIA_UPLOAD_LIMIT,
  MEDIA_UPLOAD_MESSAGES,
  MEDIA_UPLOAD_TYPES,
  declaredImageKind,
  hasTransparency,
  passesUnchanged,
  preparationAttempts,
  preparedType,
  serverTypeOf,
  sniffImageKind,
  targetSize,
  undecodableMessage,
  uploadProblem,
} from "../src/lib/media-upload-rules";
import { MediaPreparationError, prepareImageForUpload } from "../src/lib/media-upload-prepare";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import { createMediaOperations, MediaOperationError, type MediaOperations } from "../src/lib/media-operations";

// Photos straight from a phone or camera must upload: the browser prepares them (media-upload-prepare.ts) by the
// rules in media-upload-rules.ts, the server keeps its own limits.

const MB = 1024 * 1024;
const read = (file: string) => readFileSync(file, "utf8");
// A website that removed the Flyer Studio has no picker of its own.
const flyerPicker = "src/components/admin/flyers/image-picker.tsx";
const hasFlyerStudio = existsSync(flyerPicker);
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap(name => {
    const file = path.join(dir, name);
    return statSync(file).isDirectory() ? walk(file) : [file];
  });
/** The start of an ISO media file (HEIC, AVIF) with its major and compatible brands. */
function ftyp(major: string, ...compatible: string[]) {
  const size = 16 + compatible.length * 4;
  return new Uint8Array([
    0,
    0,
    0,
    size,
    ...Buffer.from("ftyp" + major),
    0,
    0,
    0,
    0,
    ...Buffer.from(compatible.join("")),
    ...new Uint8Array(24),
  ]);
}

test("the format a file claims comes from its type, or from its ending where the system names none", () => {
  assert.equal(declaredImageKind({ name: "a.bin", type: "image/jpeg" }), "jpeg");
  assert.equal(declaredImageKind({ name: "a", type: "image/png" }), "png");
  assert.equal(declaredImageKind({ name: "a", type: "image/webp" }), "webp");
  assert.equal(declaredImageKind({ name: "a", type: "image/avif" }), "avif");
  assert.equal(declaredImageKind({ name: "a", type: "image/heic" }), "heic");
  assert.equal(declaredImageKind({ name: "a", type: "image/heif" }), "heic");
  assert.equal(declaredImageKind({ name: "a", type: "IMAGE/JPEG" }), "jpeg");
  // Chrome and Firefox on Windows and Linux report no type for HEIC.
  assert.equal(declaredImageKind({ name: "IMG_0042.HEIC", type: "" }), "heic");
  assert.equal(declaredImageKind({ name: "foto.heif", type: "application/octet-stream" }), "heic");
  assert.equal(declaredImageKind({ name: "urlaub.JPG", type: "" }), "jpeg");
  assert.equal(declaredImageKind({ name: "logo.avif", type: "" }), "avif");
  // A named type decides; the ending does not rescue another format.
  assert.equal(declaredImageKind({ name: "film.jpg", type: "image/gif" }), undefined);
  assert.equal(declaredImageKind({ name: "grafik.svg", type: "image/svg+xml" }), undefined);
  assert.equal(declaredImageKind({ name: "brief.pdf", type: "application/pdf" }), undefined);
  assert.equal(declaredImageKind({ name: "ohne-endung", type: "" }), undefined);
  assert.equal(declaredImageKind({}), undefined);
});

test("the first bytes show the real format", async () => {
  const pixels = { create: { width: 8, height: 8, channels: 4 as const, background: "#c33" } };
  const head = async (image: { toBuffer: () => Promise<Buffer> }) =>
    new Uint8Array((await image.toBuffer()).subarray(0, 64));
  assert.equal(sniffImageKind(await head(sharp(pixels).jpeg())), "jpeg");
  assert.equal(sniffImageKind(await head(sharp(pixels).png())), "png");
  assert.equal(sniffImageKind(await head(sharp(pixels).webp())), "webp");
  assert.equal(sniffImageKind(await head(sharp(pixels).avif())), "avif");
  // iPhone photo, HEIF with HEVC from other cameras, and AVIF named only among the compatible brands.
  assert.equal(sniffImageKind(ftyp("heic", "mif1", "heic")), "heic");
  assert.equal(sniffImageKind(ftyp("mif1", "mif1", "heic")), "heic");
  assert.equal(sniffImageKind(ftyp("heix")), "heic");
  assert.equal(sniffImageKind(ftyp("mif1", "mif1", "avif", "miaf")), "avif");
  assert.equal(sniffImageKind(ftyp("avis")), "avif");
  // Video and other containers are no pictures.
  assert.equal(sniffImageKind(ftyp("isom", "isom", "mp42")), undefined);
  assert.equal(sniffImageKind(ftyp("qt  ")), undefined);
  assert.equal(sniffImageKind(Buffer.from("GIF89a..........")), undefined);
  assert.equal(sniffImageKind(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), undefined);
  assert.equal(sniffImageKind(new Uint8Array()), undefined);
  assert.equal(sniffImageKind(new Uint8Array([0xff, 0xd8])), undefined);
});

test("problems are explained before any work, in plain words", () => {
  assert.equal(uploadProblem({ name: "a.webp", type: "image/webp", size: 1000 }), undefined);
  // Phone photos: far above the server limit, HEIC and AVIF are welcome.
  assert.equal(uploadProblem({ name: "IMG_1.jpg", type: "image/jpeg", size: 15 * MB }), undefined);
  assert.equal(uploadProblem({ name: "IMG_1.HEIC", type: "", size: 3 * MB }), undefined);
  assert.equal(uploadProblem({ name: "a.avif", type: "image/avif", size: 3 * MB }), undefined);
  assert.equal(uploadProblem({ name: "a.jpg", type: "image/jpeg", size: MEDIA_SOURCE_LIMIT }), undefined);
  // The bytes count more than a missing or wrong name.
  assert.equal(uploadProblem({ name: "ohne-endung", type: "", size: 1000 }, "jpeg"), undefined);
  assert.equal(uploadProblem({ name: "film.gif", type: "image/gif", size: 1000 }), MEDIA_UPLOAD_MESSAGES.unsupported);
  assert.equal(
    uploadProblem({ name: "a.pdf", type: "application/pdf", size: 1000 }),
    MEDIA_UPLOAD_MESSAGES.unsupported,
  );
  assert.equal(uploadProblem({ name: "a.png", type: "image/png", size: 0 }), MEDIA_UPLOAD_MESSAGES.empty);
  assert.equal(
    uploadProblem({ name: "a.png", type: "image/png", size: MEDIA_SOURCE_LIMIT + 1 }),
    MEDIA_UPLOAD_MESSAGES.sourceTooLarge,
  );
  assert.match(MEDIA_UPLOAD_MESSAGES.unsupported, /JPG, PNG, WebP, AVIF oder HEIC/);
  assert.match(MEDIA_UPLOAD_MESSAGES.sourceTooLarge, /64 MB/);
  assert.equal(MEDIA_SOURCE_LIMIT, 64 * MB);
});

test("a browser that cannot open a format says what to do", () => {
  assert.equal(undecodableMessage("heic"), MEDIA_UPLOAD_MESSAGES.heic);
  assert.equal(undecodableMessage("avif"), MEDIA_UPLOAD_MESSAGES.avif);
  for (const kind of ["jpeg", "png", "webp", undefined] as const)
    assert.equal(undecodableMessage(kind), MEDIA_UPLOAD_MESSAGES.unreadable);
  assert.match(MEDIA_UPLOAD_MESSAGES.heic, /HEIC/);
  assert.match(MEDIA_UPLOAD_MESSAGES.heic, /als JPG/);
  assert.match(MEDIA_UPLOAD_MESSAGES.heic, /Safari/);
  assert.match(MEDIA_UPLOAD_MESSAGES.avif, /als JPG oder PNG/);
  assert.match(MEDIA_UPLOAD_MESSAGES.unreadable, /als JPG/);
  assert.match(MEDIA_UPLOAD_MESSAGES.notReduced, /als JPG/);
});

test("every upload message has an English version and names no technical detail", () => {
  for (const message of Object.values(MEDIA_UPLOAD_MESSAGES)) {
    const english = adminCoreEnglish[message];
    assert.ok(english, `no English text for „${message}“`);
    assert.notEqual(english, message);
    for (const text of [message, english])
      assert.doesNotMatch(text, /Error|Exception|undefined|null|Canvas|Blob|decode|MIME|\{|\}/, text);
  }
  for (const text of [
    "Bild wird vorbereitet …",
    "Bild {p1} von {p2} wird vorbereitet …",
    "JPG, PNG, WebP, AVIF oder HEIC · große Fotos werden automatisch verkleinert",
  ])
    assert.ok(adminCoreEnglish[text], `no English text for „${text}“`);
  assert.match(adminCoreEnglish["Bild {p1} von {p2} wird vorbereitet …"], /\{p1\}.*\{p2\}/);
});

test("only a file the server takes as it is goes through unchanged", () => {
  const small = { size: 900_000, width: 2000, height: 1500 };
  for (const kind of ["jpeg", "png", "webp"] as const) assert.equal(passesUnchanged({ kind, ...small }), true, kind);
  // The server reads neither AVIF nor HEIC, and nothing it cannot recognise by its bytes.
  for (const kind of ["avif", "heic", undefined] as const) assert.equal(passesUnchanged({ kind, ...small }), false);
  assert.equal(passesUnchanged({ kind: "jpeg", size: MEDIA_UPLOAD_LIMIT, width: 2560, height: 2560 }), true);
  assert.equal(passesUnchanged({ kind: "jpeg", size: MEDIA_UPLOAD_LIMIT + 1, width: 2000, height: 1500 }), false);
  // Small in bytes, but more pixels than the server keeps: the browser scales it.
  assert.equal(passesUnchanged({ kind: "jpeg", size: 900_000, width: 2561, height: 1000 }), false);
  assert.equal(passesUnchanged({ kind: "png", size: 900_000, width: 1000, height: 6000 }), false);
  assert.equal(passesUnchanged({ kind: "png", size: 0, width: 10, height: 10 }), false);
  assert.equal(serverTypeOf("jpeg"), "image/jpeg");
  assert.equal(serverTypeOf("png"), "image/png");
  assert.equal(serverTypeOf("webp"), "image/webp");
  assert.equal(serverTypeOf("heic"), undefined);
  assert.equal(serverTypeOf("avif"), undefined);
  assert.equal(serverTypeOf(undefined), undefined);
});

test("the long edge shrinks to 2560 pixels, proportions stay and nothing is enlarged", () => {
  assert.equal(MEDIA_MAX_EDGE, 2560);
  assert.deepEqual(targetSize(6000, 4000), { width: 2560, height: 1707 });
  assert.deepEqual(targetSize(4000, 6000), { width: 1707, height: 2560 });
  assert.deepEqual(targetSize(4032, 3024), { width: 2560, height: 1920 });
  assert.deepEqual(targetSize(2560, 2560), { width: 2560, height: 2560 });
  assert.deepEqual(targetSize(1200, 800), { width: 1200, height: 800 });
  assert.deepEqual(targetSize(1200, 800, 600), { width: 600, height: 400 });
  // Panoramas keep at least one pixel of height.
  assert.deepEqual(targetSize(20000, 3), { width: 2560, height: 1 });
  assert.deepEqual(targetSize(0, 0), { width: 1, height: 1 });
});

test("the prepared format is WebP; without a WebP encoder transparency keeps PNG, photos become JPEG", () => {
  assert.equal(preparedType({ webp: true, transparent: false }), "image/webp");
  assert.equal(preparedType({ webp: true, transparent: true }), "image/webp");
  assert.equal(preparedType({ webp: false, transparent: true }), "image/png");
  assert.equal(preparedType({ webp: false, transparent: false }), "image/jpeg");
  assert.equal(hasTransparency(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255])), false);
  assert.equal(hasTransparency(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 254])), true);
  assert.equal(hasTransparency(new Uint8ClampedArray([0, 0, 0, 0])), true);
  assert.equal(hasTransparency(new Uint8ClampedArray()), false);
});

test("attempts step down until a picture fits: first quality, then pixels", () => {
  for (const type of ["image/webp", "image/jpeg"] as const) {
    const attempts = preparationAttempts(type, 6000);
    assert.deepEqual(attempts[0], { edge: 2560, quality: 0.9 });
    assert(attempts.length >= 6);
    assert(attempts.at(-1)!.edge <= 1024 && attempts.at(-1)!.quality! >= 0.6);
    for (const [index, attempt] of attempts.entries()) {
      assert(attempt.quality! > 0.5 && attempt.quality! <= 0.9);
      if (!index) continue;
      const before = attempts[index - 1];
      // Every step is smaller than the one before: fewer pixels, or the same pixels at less quality.
      assert(attempt.edge < before.edge || (attempt.edge === before.edge && attempt.quality! < before.quality!));
    }
    assert.deepEqual(
      attempts.slice(0, 3).map(attempt => attempt.edge),
      [2560, 2560, 2560],
    );
  }
  // PNG has no quality: only pixels.
  const lossless = preparationAttempts("image/png", 6000);
  assert.deepEqual(lossless[0], { edge: 2560 });
  assert(
    lossless.every(
      (attempt, index) => attempt.quality === undefined && (!index || attempt.edge < lossless[index - 1].edge),
    ),
  );
  assert(lossless.at(-1)!.edge <= 800);
  // A picture smaller than a step is never enlarged, and no attempt repeats.
  const small = preparationAttempts("image/webp", 1500);
  assert.deepEqual(small[0], { edge: 1500, quality: 0.9 });
  assert(small.every(attempt => attempt.edge <= 1500));
  for (const [index, attempt] of small.entries())
    if (index)
      assert(
        attempt.edge < small[index - 1].edge ||
          (attempt.edge === small[index - 1].edge && attempt.quality! < small[index - 1].quality!),
      );
  assert.deepEqual(preparationAttempts("image/png", 700), [{ edge: 700 }, { edge: 640 }]);
  assert.deepEqual(preparationAttempts("image/png", 300), [{ edge: 300 }]);
});

test("the prepared picture stays comfortably below a server limit that has not moved", async () => {
  assert.equal(MEDIA_UPLOAD_LIMIT, 4 * MB);
  assert(MEDIA_PREPARED_LIMIT <= MEDIA_UPLOAD_LIMIT - 400 * 1024);
  assert.deepEqual([...MEDIA_UPLOAD_TYPES], ["image/jpeg", "image/png", "image/webp"]);
  // The server itself: types, 4 MB and the 2560 pixels are its own lines, not the browser's.
  const server = read("src/lib/media-operations.ts");
  assert.match(server, /\["image\/jpeg", "image\/png", "image\/webp"\]\.includes\(file\.type\)/);
  assert.match(server, /file\.size > 4 \* 1024 \* 1024/);
  assert.match(server, /\.resize\(2560, 2560, \{ fit: "inside", withoutEnlargement: true \}\)/);
  assert.match(
    read("src/app/api/admin/[...action]/route.ts"),
    /limitedBody\(request, Math\.floor\(4\.4 \* 1024 \* 1024\)\)/,
  );
  const io: MediaOperations = {
    configured: () => true,
    put: async () => ({ url: "https://own.public.blob.vercel-storage.com/a.webp" }),
    removeBlob: async () => {},
    save: async () => {},
    find: async () => null,
    referenced: async () => false,
    removeRecord: async () => {},
  };
  const operations = createMediaOperations(io);
  const pixel = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#333" } })
    .jpeg()
    .toBuffer();
  const tooLarge = new File([pixel, new Uint8Array(MEDIA_UPLOAD_LIMIT)], "a.jpg", { type: "image/jpeg" });
  await assert.rejects(operations.upload(tooLarge), (error: unknown) => {
    assert(error instanceof MediaOperationError);
    assert.equal(error.status, 413);
    return true;
  });
  for (const type of ["image/heic", "image/avif", "image/gif", ""])
    await assert.rejects(operations.upload(new File([pixel], "a.jpg", { type })), MediaOperationError, type);
  // A file whose bytes do not match its type is refused: the browser sends the type the bytes show.
  await assert.rejects(operations.upload(new File([pixel], "a.png", { type: "image/png" })), MediaOperationError);
  assert.equal((await operations.upload(new File([pixel], "a.png", { type: "image/jpeg" }))).type, "image/webp");
});

// ── The preparation itself, with a canvas that answers like a browser ───────────────────────────────────────────────

interface FakeBrowser {
  /** Pixel size of the decoded picture; null: this browser cannot open the file. */
  picture: { width: number; height: number } | null;
  /** Bytes of an encoded result. */
  bytes: (type: string, width: number, height: number, quality?: number) => number;
  webp?: boolean;
  transparent?: boolean;
  log: string[];
}

async function inBrowser<T>(browser: FakeBrowser, work: () => Promise<T>): Promise<T> {
  const scope = globalThis as Record<string, unknown>;
  const before = { createImageBitmap: scope.createImageBitmap, document: scope.document, Image: scope.Image };
  scope.createImageBitmap = async (_file: File, options?: { imageOrientation?: string }) => {
    browser.log.push(`open ${options?.imageOrientation}`);
    if (!browser.picture) throw new Error("The source image could not be decoded.");
    return { ...browser.picture, close: () => browser.log.push("close") };
  };
  // The <img> fallback fails like the bitmap does.
  scope.Image = class {
    decode = async () => {
      throw new Error("EncodingError");
    };
  };
  scope.document = {
    createElement: () => {
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage: (_source: unknown, _x: number, _y: number, width: number, height: number) =>
            browser.log.push(`draw ${width}x${height}`),
          getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, browser.transparent ? 0 : 255]) }),
        }),
        toBlob: (done: (blob: Blob) => void, type: string, quality?: number) => {
          const written = type === "image/webp" && browser.webp === false ? "image/png" : type;
          browser.log.push(`${written.slice(6)} ${canvas.width}x${canvas.height}${quality ? ` q${quality}` : ""}`);
          const size = browser.bytes(written, canvas.width, canvas.height, quality);
          done(new Blob([new Uint8Array(size)], { type: written }));
        },
      };
      return canvas;
    },
  };
  try {
    return await work();
  } finally {
    Object.assign(scope, before);
  }
}
/** A file whose first bytes are the given format; `size` pads it. */
async function fileOf(kind: "jpeg" | "png" | "webp" | "heic" | "noise", name: string, type: string, size = 0) {
  const pixels = sharp({ create: { width: 4, height: 4, channels: 4, background: "#369" } });
  const start =
    kind === "heic"
      ? Buffer.from(ftyp("heic", "mif1", "heic"))
      : kind === "noise"
        ? Buffer.from("this is no picture at all, just some text in a file")
        : await pixels[kind]().toBuffer();
  return new File([start, new Uint8Array(Math.max(0, size - start.length))], name, { type, lastModified: 1234 });
}
test("a phone photo above the limit is opened upright, scaled to 2560 pixels and sent as WebP", async () => {
  const browser: FakeBrowser = { picture: { width: 6000, height: 4000 }, bytes: () => 800_000, log: [] };
  const photo = await fileOf("jpeg", "IMG_2041.JPG", "image/jpeg", 9 * MB);
  const prepared = await inBrowser(browser, () => prepareImageForUpload(photo));
  assert.notEqual(prepared, photo);
  assert.equal(prepared.type, "image/webp");
  assert.equal(prepared.size, 800_000);
  // The name stays the one the editor chose: the library shows it.
  assert.equal(prepared.name, "IMG_2041.JPG");
  assert.equal(prepared.lastModified, 1234);
  assert.deepEqual(browser.log, ["open from-image", "draw 2560x1707", "webp 2560x1707 q0.9", "close"]);
  // The media manager prepares, admin-app.tsx asks again: no second pass.
  browser.log.length = 0;
  assert.equal(await inBrowser(browser, () => prepareImageForUpload(prepared)), prepared);
  assert.deepEqual(browser.log, []);
});

test("a file within the server rules is sent as it is", async () => {
  const browser: FakeBrowser = { picture: { width: 1600, height: 1200 }, bytes: () => 1, log: [] };
  const small = await fileOf("jpeg", "laden.jpg", "image/jpeg", 300_000);
  assert.equal(await inBrowser(browser, () => prepareImageForUpload(small)), small);
  assert.deepEqual(browser.log, ["open from-image", "close"]);
  // Exactly at both limits.
  const edge = await fileOf("png", "plan.png", "image/png", MEDIA_UPLOAD_LIMIT);
  browser.picture = { width: 2560, height: 2560 };
  assert.equal(await inBrowser(browser, () => prepareImageForUpload(edge)), edge);
});

test("small in bytes but large in pixels: the browser scales it", async () => {
  const browser: FakeBrowser = { picture: { width: 3024, height: 4032 }, bytes: () => 600_000, log: [] };
  const photo = await fileOf("jpeg", "hochkant.jpg", "image/jpeg", 2 * MB);
  const prepared = await inBrowser(browser, () => prepareImageForUpload(photo));
  assert.equal(prepared.type, "image/webp");
  assert.deepEqual(browser.log, ["open from-image", "draw 1920x2560", "webp 1920x2560 q0.9", "close"]);
});

test("a result that is still too large loses quality first, then pixels", async () => {
  // A very detailed picture: about 1.3 bytes per pixel at full quality.
  const bytes = (_type: string, width: number, height: number, quality = 1) =>
    Math.round(width * height * 1.3 * quality ** 3);
  const browser: FakeBrowser = { picture: { width: 6000, height: 4000 }, bytes, log: [] };
  const photo = await fileOf("jpeg", "wiese.jpg", "image/jpeg", 14 * MB);
  const prepared = await inBrowser(browser, () => prepareImageForUpload(photo));
  assert.deepEqual(browser.log, [
    "open from-image",
    "draw 2560x1707",
    "webp 2560x1707 q0.9",
    "webp 2560x1707 q0.82",
    "close",
  ]);
  assert(prepared.size <= MEDIA_PREPARED_LIMIT);
  // Even more detail: the size goes down as well, and the last step always ends the loop.
  browser.log.length = 0;
  browser.bytes = (_type, width, height, quality = 1) => Math.round(width * height * 3 * quality ** 3);
  const dense = await inBrowser(browser, async () =>
    prepareImageForUpload(await fileOf("jpeg", "kies.jpg", "image/jpeg", 14 * MB)),
  );
  assert(dense.size <= MEDIA_PREPARED_LIMIT);
  assert.deepEqual(browser.log.slice(1, -1), [
    "draw 2560x1707",
    "webp 2560x1707 q0.9",
    "webp 2560x1707 q0.82",
    "webp 2560x1707 q0.74",
    "draw 2048x1365",
    "webp 2048x1365 q0.8",
    "webp 2048x1365 q0.7",
  ]);
  // Nothing fits (a canvas that writes nonsense): a plain message, never a file above the limit.
  browser.bytes = () => 9 * MB;
  await assert.rejects(
    inBrowser(browser, async () => prepareImageForUpload(await fileOf("jpeg", "a.jpg", "image/jpeg", 14 * MB))),
    (error: unknown) => error instanceof MediaPreparationError && error.message === MEDIA_UPLOAD_MESSAGES.notReduced,
  );
});

test("without a WebP encoder a transparent picture stays PNG and a photo becomes JPEG", async () => {
  const logo = await fileOf("png", "logo.png", "image/png", 7 * MB);
  const safari: FakeBrowser = {
    picture: { width: 4000, height: 3000 },
    webp: false,
    transparent: true,
    // PNG of this picture: about one byte per pixel.
    bytes: (type, width, height) => (type === "image/png" ? width * height : 500_000),
    log: [],
  };
  const png = await inBrowser(safari, () => prepareImageForUpload(logo));
  assert.equal(png.type, "image/png");
  assert(png.size <= MEDIA_PREPARED_LIMIT);
  // 2560 × 1920 would be 4.9 MB: PNG loses pixels until it fits.
  assert.deepEqual(safari.log, [
    "open from-image",
    "draw 2560x1920",
    "png 2560x1920 q0.9",
    "png 2560x1920",
    "draw 2048x1536",
    "png 2048x1536",
    "close",
  ]);
  const photo = await fileOf("png", "foto.png", "image/png", 7 * MB);
  const opaque: FakeBrowser = { ...safari, transparent: false, log: [] };
  const jpeg = await inBrowser(opaque, () => prepareImageForUpload(photo));
  assert.equal(jpeg.type, "image/jpeg");
  assert.deepEqual(opaque.log.slice(1), ["draw 2560x1920", "png 2560x1920 q0.9", "jpeg 2560x1920 q0.9", "close"]);
  // With WebP the transparency is kept without a look at the pixels.
  const chrome: FakeBrowser = { ...safari, webp: true, log: [] };
  const again = await fileOf("png", "logo-2.png", "image/png", 7 * MB);
  const webp = await inBrowser(chrome, () => prepareImageForUpload(again));
  assert.equal(webp.type, "image/webp");
});

test("HEIC and AVIF are converted where the browser opens them, and explained where it does not", async () => {
  const heic = await fileOf("heic", "IMG_0042.HEIC", "", 2 * MB);
  const safari: FakeBrowser = { picture: { width: 4032, height: 3024 }, webp: false, bytes: () => 900_000, log: [] };
  const prepared = await inBrowser(safari, () => prepareImageForUpload(heic));
  assert.equal(prepared.type, "image/jpeg");
  assert.equal(prepared.name, "IMG_0042.HEIC");
  // Small and within 2560 pixels, but the server does not read HEIC: converted all the same.
  const smallHeic = await fileOf("heic", "klein.heic", "image/heic", 200_000);
  safari.picture = { width: 800, height: 600 };
  safari.log.length = 0;
  assert.equal((await inBrowser(safari, () => prepareImageForUpload(smallHeic))).type, "image/jpeg");
  assert(safari.log.includes("draw 800x600"));

  const chrome: FakeBrowser = { picture: null, bytes: () => 1, log: [] };
  const message = (file: File) =>
    inBrowser(chrome, () => prepareImageForUpload(file)).then(
      () => "uploaded",
      (error: unknown) => {
        assert(error instanceof MediaPreparationError, String(error));
        return error.message;
      },
    );
  assert.equal(await message(await fileOf("heic", "IMG_0043.HEIC", "")), MEDIA_UPLOAD_MESSAGES.heic);
  // Random bytes under a phone name: the claimed format chooses the advice.
  assert.equal(await message(await fileOf("noise", "kaputt.heic", "image/heic")), MEDIA_UPLOAD_MESSAGES.heic);
  assert.equal(await message(await fileOf("noise", "kaputt.avif", "image/avif")), MEDIA_UPLOAD_MESSAGES.avif);
  assert.equal(await message(await fileOf("noise", "kaputt.jpg", "image/jpeg")), MEDIA_UPLOAD_MESSAGES.unreadable);
  assert.equal(await message(await fileOf("noise", "brief.pdf", "application/pdf")), MEDIA_UPLOAD_MESSAGES.unsupported);
  assert.equal(await message(new File([], "leer.jpg", { type: "image/jpeg" })), MEDIA_UPLOAD_MESSAGES.empty);
  // A large photo the browser cannot open cannot be reduced either.
  assert.equal(
    await message(await fileOf("jpeg", "gross.jpg", "image/jpeg", 6 * MB)),
    MEDIA_UPLOAD_MESSAGES.unreadable,
  );
});

test("the bytes decide the type that is sent, and the server judges what the browser cannot open", async () => {
  // A WebP saved as ".jpg" (common after "save image as"): unchanged bytes, the right type.
  const browser: FakeBrowser = { picture: { width: 1200, height: 800 }, bytes: () => 1, log: [] };
  const renamed = await fileOf("webp", "download.jpg", "image/jpeg", 100_000);
  const sent = await inBrowser(browser, () => prepareImageForUpload(renamed));
  assert.equal(sent.type, "image/webp");
  assert.equal(sent.name, "download.jpg");
  assert.equal(sent.size, renamed.size);
  assert.deepEqual(new Uint8Array(await sent.arrayBuffer()), new Uint8Array(await renamed.arrayBuffer()));
  // A JPEG without type or ending.
  const bare = await fileOf("jpeg", "foto", "", 100_000);
  assert.equal((await inBrowser(browser, () => prepareImageForUpload(bare))).type, "image/jpeg");
  // Within the server rules, but this browser fails to open it: the server decides.
  const odd = await fileOf("png", "sonderfall.png", "image/png", 100_000);
  const blind: FakeBrowser = { picture: null, bytes: () => 1, log: [] };
  assert.equal(await inBrowser(blind, () => prepareImageForUpload(odd)), odd);
});

test("an unexpected failure of the browser never reaches the editor as a raw error", async () => {
  const browser: FakeBrowser = {
    picture: { width: 6000, height: 4000 },
    bytes: () => {
      throw new RangeError("Array buffer allocation failed");
    },
    log: [],
  };
  const photo = await fileOf("jpeg", "a.jpg", "image/jpeg", 9 * MB);
  await assert.rejects(
    inBrowser(browser, () => prepareImageForUpload(photo)),
    (error: unknown) => error instanceof MediaPreparationError && error.message === MEDIA_UPLOAD_MESSAGES.notReduced,
  );
  assert.equal(browser.log.at(-1), "close", "the decoded picture is released");
});

// ── Every upload into the media library uses the preparation ────────────────────────────────────────────────────────

test("every place that uploads into the media library prepares the picture with the shared helper", () => {
  const sources = walk("src").filter(file => /\.tsx?$/.test(file));
  const uploaders = sources.filter(file =>
    /["']\/api\/admin\/media["'],\s*\{\s*method:\s*["']POST["']/.test(read(file)),
  );
  assert.deepEqual(
    uploaders.sort(),
    ["src/components/admin/admin-app.tsx", flyerPicker, "src/components/site/editing-fields.tsx"].filter(
      file => file !== flyerPicker || hasFlyerStudio,
    ),
  );
  for (const file of [...uploaders, "src/components/admin/media-manager.tsx"]) {
    const source = read(file);
    assert.match(source, /import \{ prepareImageForUpload \} from "@\/lib\/media-upload-prepare";/, file);
    // What is appended to the form or handed on is the prepared file.
    assert.match(source, /await prepareImageForUpload\(file\)/, file);
    assert.doesNotMatch(source, /form\.append\("file", file\)/, file);
    // No second, older rule in front of it.
    assert.doesNotMatch(source, /4 \* 1024 \* 1024|höchstens 4 MB|größer als 4 MB/, file);
  }
  // No other canvas code scales pictures for the library.
  if (hasFlyerStudio) assert.doesNotMatch(read(flyerPicker), /toBlob|createImageBitmap/);
  // The media manager and the canvas dialog offer phone formats and show the step.
  for (const file of ["src/components/admin/media-manager.tsx", "src/components/site/editing-fields.tsx"]) {
    const source = read(file);
    assert.match(source, /accept=\{MEDIA_UPLOAD_ACCEPT\}/, file);
    assert.match(source, /t\("Bild wird vorbereitet …"\)/, file);
    assert.match(source, /role="status"/, file);
    assert.doesNotMatch(source, /accept="image\//, file);
  }
  assert.match(read("src/components/admin/media-manager.tsx"), /t\("Bild \{p1\} von \{p2\} wird vorbereitet …"/);
  for (const part of ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif", ".heic"])
    assert(MEDIA_UPLOAD_ACCEPT.split(",").includes(part), part);
  // The demo adapter of the canvas dialog gets the prepared file, too.
  assert.match(read("src/components/site/editing-fields.tsx"), /mediaAdapter\.upload\(prepared\)/);
});

test("the progress text fits a 320 px phone, in the media area and in the picture chooser", () => {
  const css = read("src/styles/admin.css");
  const phone = css.slice(css.indexOf("@media (max-width: 760px) {", css.indexOf(".cms-upload-compact {")));
  // Search field and upload button share a row on wide screens only.
  assert.match(phone, /\.cms-media-toolbar \{[^}]*flex-wrap: wrap;/);
  assert.match(phone, /\.cms-upload-compact \{[^}]*max-width: 100%;/);
  // "Bild 2 von 5 wird vorbereitet …" wraps inside the button, the button never leaves the dialog.
  assert.match(phone, /\.cms-upload-compact \.cms-button \{[^}]*max-width: 100%;[^}]*white-space: normal;/);
  // The chooser sits beside a search field: a short hint there, the formats in the media area.
  const manager = read("src/components/admin/media-manager.tsx");
  assert.match(
    manager,
    /compact\s+\? t\("Große Fotos werden automatisch verkleinert"\)\s+: t\("JPG, PNG, WebP, AVIF oder HEIC · große Fotos werden automatisch verkleinert"\)/,
  );
  assert.ok(adminCoreEnglish["Große Fotos werden automatisch verkleinert"]);
});

test("the Flyer Studio keeps its formats and messages", { skip: !hasFlyerStudio }, () => {
  const picker = read(flyerPicker);
  assert.match(
    picker,
    /if \(!\(MEDIA_UPLOAD_TYPES as readonly string\[\]\)\.includes\(file\.type\)\)\s+throw new Error\("Bitte wählen Sie ein JPG-, PNG- oder WebP-Bild\."\);/,
  );
  assert.match(picker, /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(picker, /t\("Bild wird vorbereitet …"\)/);
});
