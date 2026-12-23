import { Heading } from "./heading.tsx"
import { ThemeBuilder } from "./theme-builder.tsx"
import { Playground } from "./playground.tsx"
import { File, Files, Folder } from "fumadocs-ui/components/files"
import defaultMdxComponents from "fumadocs-ui/mdx"
import type { MDXComponents } from "mdx/types"

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    h2: (props) => <Heading as="h2" {...props} />,
    h3: (props) => <Heading as="h3" {...props} />,
    h4: (props) => <Heading as="h4" {...props} />,
    ThemeBuilder,
    Playground,
    File,
    Files,
    Folder,
    ...components,
  } satisfies MDXComponents
}

export const useMDXComponents = getMDXComponents

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>
}
