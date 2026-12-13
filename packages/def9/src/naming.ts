type EsEnding = "ss" | "us" | "x" | "z" | "ch" | "sh"

export type PluralName<Name extends string> = string extends Name
  ? string
  : Name extends `${string}${EsEnding}`
    ? `${Name}es`
    : Name extends `${string}s`
      ? Name
      : `${Name}s`

export function pluralName<const Name extends string>(
  name: Name
): PluralName<Name>
export function pluralName(name: string) {
  if (/(?:ss|us|x|z|ch|sh)$/.test(name)) return `${name}es`
  if (name.endsWith("s")) return name
  return `${name}s`
}
