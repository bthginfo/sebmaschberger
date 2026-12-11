/**
 * The contact form stores this subject when a visitor gives none (src/lib/validation.ts). It is a text of the CMS,
 * not of the visitor, so the inbox and the overview show it in the language of the CMS.
 */
export const DEFAULT_INQUIRY_SUBJECT = "Allgemeine Anfrage";

export function inquirySubject(subject: string | undefined, t: (message: string) => string) {
  return !subject || subject === DEFAULT_INQUIRY_SUBJECT ? t(DEFAULT_INQUIRY_SUBJECT) : subject;
}
