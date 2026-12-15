import {
  Box,
  Text,
  render,
  useApp,
  useInput,
  useIsScreenReaderEnabled,
  useWindowSize,
} from "ink"
import { useState } from "react"
import { basename } from "node:path"

import { Banner } from "./banner-view.tsx"
import { wantsBanner, wantsBannerStyle } from "./banner.ts"

type CommandItem = { name: string; description: string }

function CommandMenu<Item extends CommandItem>({
  commands,
  onSelect,
  version,
}: {
  commands: readonly Item[]
  onSelect: (command: Item) => void
  version: string
}) {
  const [index, setIndex] = useState(0)
  const { exit } = useApp()
  const { columns } = useWindowSize()
  const screenReader = useIsScreenReaderEnabled()
  const styled = wantsBannerStyle()
  const nameWidth = Math.max(...commands.map(({ name }) => name.length))
  const stacked = columns < 56

  useInput((input, key) => {
    if (key.escape || input === "q") {
      exit()
    } else if (key.upArrow) {
      setIndex((previous) => Math.max(0, previous - 1))
    } else if (key.downArrow) {
      setIndex((previous) => Math.min(commands.length - 1, previous + 1))
    } else if (key.return) {
      onSelect(commands[index])
      exit()
    }
  })

  return (
    <Box flexDirection="column" gap={1} paddingTop={1}>
      {wantsBanner() && (
        <Banner
          columns={columns}
          version={version}
          screenReader={screenReader}
        />
      )}
      <Box flexDirection="column" paddingX={2} gap={1}>
        <Box flexDirection="column">
          <Text bold>Commands</Text>
          <Text dimColor={styled} wrap="truncate-start">
            {stacked ? basename(process.cwd()) : process.cwd()}
          </Text>
        </Box>
        <Box flexDirection="column">
          {commands.map(({ name, description }, position) => {
            const selected = position === index
            return (
              <Box key={name} flexDirection={stacked ? "column" : "row"}>
                <Text
                  bold={selected}
                  color={selected && styled ? "cyan" : undefined}
                >
                  {selected ? (screenReader ? "Selected: " : "› ") : "  "}
                  {stacked ? name : name.padEnd(nameWidth + 2)}
                </Text>
                <Box paddingLeft={stacked ? 2 : 0} flexShrink={1}>
                  <Text>{description}</Text>
                </Box>
              </Box>
            )
          })}
        </Box>
        <Text dimColor={styled}>↑↓ Select · Enter Run · Esc Quit</Text>
      </Box>
    </Box>
  )
}

export async function selectCommand<Item extends CommandItem>(
  commands: readonly Item[],
  version: string
) {
  let selected: Item | undefined
  const { waitUntilExit } = render(
    <CommandMenu
      commands={commands}
      version={version}
      onSelect={(command) => {
        selected = command
      }}
    />,
    { interactive: true }
  )
  await waitUntilExit()
  return selected
}
