// Finding and replacing code in Foundry's shader sources. Pure text functions. Everything here compares the actual
// code: when a Foundry update changes a shader, nothing matches and the shader stays as it is.

const tokenize = code => code.match(/[\w.]+|\S/g) ?? [];

/** Remove the comments of a shader source. */
export const stripComments = source => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

/**
 * Find code in a source without comments, no matter how it is formatted.
 * @returns {string|null}   The code as it is written in the source
 */
export function findCode(source, code) {
  const pattern = tokenize(code).map(token => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*");
  return source.match(new RegExp(`(?<!\\w)${pattern}(?!\\w)`))?.[0] ?? null;
}

/**
 * Replace several pieces of code, or none if one of them is missing.
 * @param {string} source                       A source without comments
 * @param {[find: string, replace: string][]} replacements
 * @returns {string|null}
 */
export function replaceCode(source, replacements) {
  for (const [find, replace] of replacements) {
    const code = findCode(source, find);
    if (code === null) return null;
    source = source.replace(code, () => replace);
  }
  return source;
}
