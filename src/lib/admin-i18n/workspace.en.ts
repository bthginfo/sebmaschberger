// The English texts of the CMS, the members area and the sign-in page in lookup order. Reached through import() only
// (src/components/admin/admin-language-provider.tsx): a workspace shown in German never downloads this file.
// The Flyer Studio and the Presentation Studio add their own dictionaries the same way (flyers.en.ts, presentations.en.ts).
import { adminCoreEnglish } from "./core.en";
import { adminModuleEnglish } from "./modules.en";
import { adminHelpGuideEnglish } from "./help-guides.en";

export const adminWorkspaceEnglish = [adminCoreEnglish, adminModuleEnglish, adminHelpGuideEnglish] as const;
