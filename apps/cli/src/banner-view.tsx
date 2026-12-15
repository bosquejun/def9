import { Box, Text } from "ink"
import { useEffect, useState } from "react"

import {
  bannerLabel,
  bannerRows,
  bannerSpacing,
  frameMs,
  sweepFrames,
  wantsBannerAnimation,
  wantsBannerStyle,
} from "./banner.ts"

export function Banner({
  columns,
  version,
  screenReader,
}: {
  columns: number
  version: string
  screenReader: boolean
}) {
  const [frame, setFrame] = useState(0)
  const animate = !screenReader && wantsBannerAnimation(columns)
  const styled = wantsBannerStyle()
  const { inset, captionGap } = bannerSpacing(columns)

  useEffect(() => {
    if (!animate) return
    let next = 0
    const timer = setInterval(() => {
      setFrame(++next)
      if (next >= sweepFrames) clearInterval(timer)
    }, frameMs)
    return () => clearInterval(timer)
  }, [animate])

  if (screenReader) return <Text>Def9 v{version}</Text>

  return (
    <Box flexDirection="column" paddingLeft={inset}>
      {bannerRows(columns, animate ? frame : undefined).map((row, index) => (
        <Text key={index}>
          {row.map((segment, part) => (
            <Text key={part} dimColor={styled && segment.dim}>
              {segment.text}
            </Text>
          ))}
        </Text>
      ))}
      <Box marginTop={captionGap}>
        <Text dimColor={styled}>{bannerLabel(version, columns)}</Text>
      </Box>
    </Box>
  )
}
