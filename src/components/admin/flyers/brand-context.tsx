"use client";

// The website's brand inside the Flyer Studio: colours for the swatches, the heading and body font, the logo and the
// business details that new QR codes and templates start with. Provided once by the studio, read where needed.

import { createContext, useContext } from "react";
import type { BrandPalette, OfficeDetails, SwatchColor } from "@/lib/flyers/brand";
import type { FlyerFontId } from "@/lib/flyers/fonts";

export interface FlyerBrand {
  office: OfficeDetails;
  palette: BrandPalette;
  swatches: SwatchColor[];
  siteFonts: FlyerFontId[];
}

export const FlyerBrandContext = createContext<FlyerBrand | null>(null);
export function useFlyerBrand(): FlyerBrand {
  const brand = useContext(FlyerBrandContext);
  if (!brand) throw new Error("FlyerBrandContext missing");
  return brand;
}
