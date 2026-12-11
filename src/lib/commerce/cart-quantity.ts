/**
 * What a typed basket quantity means. An empty or half-typed field ("", "0", "1,5") is not a quantity yet: the
 * line stays as it is until a whole number from 1 arrives. Removing a line is the job of the "Entfernen" button.
 */
export function typedCartQuantity(value: string): number | null {
  const text = value.trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  const quantity = Number(text);
  return quantity >= 1 ? quantity : null;
}
