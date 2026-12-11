// QR codes are generated locally from the element's content. Editor (SVG) and PDF draw the same module matrix.

import { create } from "qrcode";
import type { QrContent } from "./schema";

/** Light border around the modules, in modules. Four is the standard's quiet zone; it is part of the element. */
export const QR_QUIET_ZONE = 2;

const vcardEscape = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");

function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
/** Telephone links accept digits and a leading plus only. */
export const telUri = (value: string) => value.replace(/(?!^\+)[^\d]/g, "");

/** The text the QR code encodes, or an empty string when required details are missing. */
export function qrPayload(content: QrContent): string {
  switch (content.kind) {
    case "url":
      return normalizeUrl(content.url);
    case "tel": {
      const number = telUri(content.number);
      return number ? `tel:${number}` : "";
    }
    case "email": {
      const address = content.address.trim();
      if (!address) return "";
      return `mailto:${address}${content.subject?.trim() ? `?subject=${encodeURIComponent(content.subject.trim())}` : ""}`;
    }
    case "vcard": {
      if (!content.name.trim()) return "";
      const [first, ...rest] = content.name.trim().split(/\s+/).reverse();
      const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${vcardEscape(first)};${vcardEscape(rest.reverse().join(" "))};;;`,
        `FN:${vcardEscape(content.name.trim())}`,
      ];
      if (content.org?.trim()) lines.push(`ORG:${vcardEscape(content.org.trim())}`);
      if (content.title?.trim()) lines.push(`TITLE:${vcardEscape(content.title.trim())}`);
      if (content.phone?.trim()) lines.push(`TEL;TYPE=WORK,VOICE:${telUri(content.phone)}`);
      if (content.email?.trim()) lines.push(`EMAIL;TYPE=INTERNET:${content.email.trim()}`);
      if (content.url?.trim()) lines.push(`URL:${normalizeUrl(content.url)}`);
      if (content.street?.trim() || content.city?.trim())
        lines.push(
          `ADR;TYPE=WORK:;;${vcardEscape(content.street?.trim() ?? "")};${vcardEscape(content.city?.trim() ?? "")};;${vcardEscape(content.postalCode?.trim() ?? "")};`,
        );
      lines.push("END:VCARD");
      return lines.join("\r\n");
    }
  }
}

export interface QrMatrix {
  size: number;
  dark: (x: number, y: number) => boolean;
}

/** Module matrix with error correction level M (15 %), or null for empty content. */
export function qrMatrix(content: QrContent): QrMatrix | null {
  const payload = qrPayload(content);
  if (!payload) return null;
  const code = create(payload, { errorCorrectionLevel: "M" });
  const { size, data } = code.modules as unknown as { size: number; data: Uint8Array };
  return { size, dark: (x, y) => Boolean(data[y * size + x]) };
}

/**
 * One path for all dark modules in a unit square (0–1), quiet zone included. Horizontal runs are merged so that
 * neighbouring modules print without hairline gaps.
 */
export function qrPath(matrix: QrMatrix): { d: string; modules: number } {
  const total = matrix.size + 2 * QR_QUIET_ZONE;
  const unit = 1 / total;
  const parts: string[] = [];
  const n = (value: number) => String(Math.round(value * 1e6) / 1e6);
  for (let y = 0; y < matrix.size; y++) {
    let x = 0;
    while (x < matrix.size) {
      if (!matrix.dark(x, y)) {
        x++;
        continue;
      }
      let end = x;
      while (end < matrix.size && matrix.dark(end, y)) end++;
      const left = (x + QR_QUIET_ZONE) * unit;
      const top = (y + QR_QUIET_ZONE) * unit;
      parts.push(`M${n(left)} ${n(top)}H${n((end + QR_QUIET_ZONE) * unit)}V${n(top + unit)}H${n(left)}Z`);
      x = end;
    }
  }
  return { d: parts.join(""), modules: total };
}

export function qrLabel(content: QrContent): string {
  switch (content.kind) {
    case "url":
      return content.url || "Webadresse";
    case "tel":
      return content.number || "Telefon";
    case "email":
      return content.address || "E-Mail";
    case "vcard":
      return content.name || "Kontaktkarte";
  }
}
