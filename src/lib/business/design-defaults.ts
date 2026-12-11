// Default document design and colour helpers. The public shop storefront imports them; keep this
// module free of zod and server code (the schema lives in design.ts).
import type { DocumentDesign } from "./design";
export const defaultDocumentDesign = (brandName = "Ihr Unternehmen", accent = "#8b613b"): DocumentDesign => ({
  brandName,
  layout: "editorial",
  font: "outfit",
  accent: /^#[a-f\d]{6}$/i.test(accent)
    ? accent
    : /^#[a-f\d]{3}$/i.test(accent)
      ? "#" +
        accent
          .slice(1)
          .split("")
          .map(c => c + c)
          .join("")
      : "#315f4d",
  ink: "#2c2118",
  paper: "#fffaf4",
  emailBackground: "#ede2d5",
  logoDataUrl: "",
  logoWidth: 114,
  logoAlign: "left",
  footer: "",
  paymentNote: "Vielen Dank für die gute Zusammenarbeit.",
  buttonRadius: 12,
});
export function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const rgb = [1, 3, 5]
      .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  };
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export const buttonInk = (accent: string) => (contrast(accent, "#ffffff") >= 4.5 ? "#ffffff" : "#102333");
