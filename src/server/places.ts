/** Lowercase words only, without accents or punctuation, padded for whole-word matching. */
const words = (text: string) =>
  ` ${text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/** Whether the place's full name appears in any of the texts. */
export function isMentioned(name: string, texts: string[]): boolean {
  const target = words(name);
  return target.trim() !== "" && texts.some((text) => words(text).includes(target));
}
