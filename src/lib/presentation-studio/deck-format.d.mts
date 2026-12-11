/** Types of deck-format.mjs (the deck script format shared by engine, build and server). */
export type DeckValue = string | DeckItem[] | undefined;
export interface DeckItem {
  [key: string]: string | undefined;
}
export interface DeckSlide {
  layout: string;
  [key: string]: unknown;
}
export interface Deck {
  meta: Record<string, unknown>;
  slides: DeckSlide[];
}
export interface DeckIssue {
  slide: number;
  layout: string;
  used: string;
}
export const LAYOUT_NAMES: readonly string[];
export const SLIDE_KEYS: Set<string>;
export const ITEM_KEYS: Set<string>;
export const LIST_KEYS: Set<string>;
export const BLOCK_KEYS: Set<string>;
export const LAYOUT_ALIASES: Record<string, string>;
export function tidyScript(source: string): string;
export function extractScript(text: string): string;
export function looksLikeDeck(text: string): boolean;
export function parseList(lines: string[]): DeckItem[];
export function parseBlock(lines: string[]): Record<string, unknown>;
export function layoutOf(value: unknown): string;
/** Script text → { meta, slides }. Never throws; `issues` collects unknown layouts. */
export function parseDeck(text: string, issues?: DeckIssue[] | unknown[]): Deck;
export function serializeSlide(slide: DeckSlide): string;
export function serializeDeck(deck: Deck): string;
