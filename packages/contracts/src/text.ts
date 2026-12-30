/**
 * Characters that a reader cannot see, or that change how the text around them
 * reads: control characters, line breaks, zero-width characters, characters that
 * change direction, and the "tag" characters that can hide words from a person
 * while a model still reads them.
 */
const HIDDEN = /[\p{Cc}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u;

export const hasHiddenCharacters = (text: string): boolean => HIDDEN.test(text);

/** Length in code points, which is how JSON Schema counts. An emoji is one, not two. */
export const codePoints = (text: string): number => Array.from(text).length;
