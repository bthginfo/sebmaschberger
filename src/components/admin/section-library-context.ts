import { createContext } from "react";
import type { SiteConfig } from "@/lib/types";

// Which optional sections the section library offers. The workspace sets these once for every editor; they live apart
// from the library dialog so the workspace frame does not load the library with them.
export const CreatorLibraryContext = createContext(false);
export const CommerceLibraryContext = createContext(false);
export const Scroll3dLibraryContext = createContext(false);
export const HospitalityLibraryContext = createContext<SiteConfig["modules"]>(undefined);
