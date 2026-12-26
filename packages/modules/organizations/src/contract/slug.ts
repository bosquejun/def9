/** The longest slug, which also fits in a domain name. */
export const maxSlugLength = 48

/**
 * "Acme, Inc." reads as "acme-inc". Never holds "_", which every ID does. A
 * name with no Latin letter or digit leaves nothing to read.
 */
export function slugify(name: string) {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, maxSlugLength)
    .replace(/-+$/, "")
}

/** The same for text that someone is still typing, who may go on after a "-". */
export function slugifyTyped(text: string) {
  const slug = slugify(text)
  return slug && /[\s\p{P}]$/u.test(text)
    ? `${slug}-`.slice(0, maxSlugLength)
    : slug
}
