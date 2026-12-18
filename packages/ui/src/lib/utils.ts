import { createCn } from "cn/config"

/** The spacing steps in globals.css, without which cn() would keep them all. */
const spacing = ["xsmall", "small", "medium", "large", "xlarge", "xxlarge"]

/** Joins class names. A later one replaces an earlier one it conflicts with. */
export const cn = createCn({
  extend: { theme: { spacing: spacing.map((step) => `space-${step}`) } },
})
