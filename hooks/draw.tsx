import type { ButtonProps, Elements } from 'claude-code'

import { expandTabs, isDrawable, shortenCommand } from './calls.js'
import type { Config } from './resolve.js'
import type { Change, Diff, DiffLine } from './diff.js'
import { findEmbedded } from './embedded.js'
import { highlight } from './highlighter.mjs'
import type { Token } from './highlighter.mjs'
import { splitAccents } from './markdown.js'
import type { Block, ListItem, Span } from './markdown.js'

/** What every drawing needs: the surface's elements and the person's config. */
export type Pen = { table: Elements['terminal']; config: Config }

/** A block's copy button: an address of its own, and what a press runs. */
export type Copy = { key: string; onPress: (text: string) => ButtonProps['onPress'] }

// Longer code is left to the engine, which draws it without a tree.
const LONGEST_CODE = 20_000
// Fence names and extensions of text without a syntax.
const PLAIN: ReadonlySet<string> = new Set(['', 'text', 'txt', 'plain', 'plaintext', 'log', 'output'])

/** The props of a text in a color, or in the terminal's own. */
export const ink = (color: string | undefined): { color?: string } => (color === undefined ? {} : { color })

/** The props of a box or text on a background, or on none. */
export const paint = (color: string | undefined): { backgroundColor?: string } =>
  color === undefined ? {} : { backgroundColor: color }

const headingColor = (config: Config, level: number): string | undefined => {
  if (level === 1) {
    return config.titleColor
  }
  return level === 2 ? config.sectionColor : config.subsectionColor
}

const plainText = (spans: readonly Span[]): string =>
  spans.map(span => ('spans' in span ? plainText(span.spans) : span.text)).join('')

const drawText = ({ config, table: { Text } }: Pen, text: string): JSX.Element => {
  if (!config.colorNumbersAndPaths) {
    return <Text>{text}</Text>
  }
  const colors = { number: config.numberColor, path: config.pathColor }
  return (
    <Text>
      {splitAccents(text).map(part =>
        part.kind === 'plain' ? part.text : <Text {...ink(colors[part.kind])}>{part.text}</Text>,
      )}
    </Text>
  )
}

/** `isNested` is for spans that have the color of the one around them. */
const drawSpans = (pen: Pen, spans: readonly Span[], isNested = false): JSX.Element[] => {
  const { config } = pen
  const { Link, Text } = pen.table

  return spans.map(span => {
    switch (span.kind) {
      case 'text':
        return isNested ? <Text>{span.text}</Text> : drawText(pen, span.text)
      case 'code':
        return <Text {...ink(config.inlineCodeColor)}>{span.text}</Text>
      case 'link':
        return (
          <Text {...ink(config.linkColor)} underline>
            <Link href={span.href}>{plainText(span.spans)}</Link>
          </Text>
        )
      case 'strong':
        return (
          <Text {...ink(config.strongColor)} weight="bold">
            {drawSpans(pen, span.spans, true)}
          </Text>
        )
      case 'emphasis':
        return (
          <Text {...ink(config.emphasisColor)} italic>
            {drawSpans(pen, span.spans, true)}
          </Text>
        )
      case 'strike':
        return <Text strikethrough>{drawSpans(pen, span.spans, true)}</Text>
    }
  })
}

const drawTokens = (
  { config, table: { Text } }: Pen,
  line: readonly Token[],
  background?: string,
): JSX.Element[] =>
  line.map(token => (
    <Text
      color={config.syntax.get(token.color.toLowerCase()) ?? token.color}
      italic={token.isItalic}
      weight={token.isBold ? 'bold' : 'regular'}
      {...paint(background)}
    >
      {token.text}
    </Text>
  ))

const isTooLong = (lines: readonly string[], { longestCode }: Config): boolean => {
  const characters = lines.reduce((sum, line) => sum + line.length, 0)
  return lines.length > longestCode || characters > LONGEST_CODE
}

const plainToken = (text: string, { foreground }: Config): Token => ({
  text,
  color: foreground,
  isItalic: false,
  isBold: false,
})

const readPlain = (code: string, config: Config): Token[][] =>
  code.split('\n').map(text => [plainToken(text, config)])

/** Code's lines in VS Code's Dracula colors, or null for a language not bundled. */
const readTokens = (code: string, language: string, config: Config): Token[][] | null =>
  PLAIN.has(language) ? readPlain(code, config) : highlight(code, language)

const drawLines = (pen: Pen, lines: readonly (readonly Token[])[]): JSX.Element => {
  const { Text } = pen.table
  return <Text>{lines.flatMap((line, index) => [index === 0 ? '' : '\n', ...drawTokens(pen, line)])}</Text>
}

/** The part of some tokens from one character to another. */
const cutTokens = (tokens: readonly Token[], from: number, to: number): Token[] => {
  let at = 0
  return tokens.flatMap(token => {
    const text = token.text.slice(Math.max(0, from - at), Math.max(0, to - at))
    at += token.text.length
    return text === '' ? [] : [{ ...token, text }]
  })
}

const joinLines = (lines: readonly (readonly Token[])[], config: Config): Token[] =>
  lines.flatMap((line, index) => [...(index === 0 ? [] : [plainToken('\n', config)]), ...line])

/** A command's first lines, the code inside it colored as its own language. */
export const drawCommand = (pen: Pen, command: string): JSX.Element => {
  const { config } = pen
  const { Text } = pen.table
  const full = expandTabs(command, config.tabWidth)
  const shown = shortenCommand(full, config)
  let tokens = joinLines(highlight(shown, 'shellscript') ?? readPlain(shown, config), config)
  for (const { from, language, to } of config.colorEmbeddedCode ? findEmbedded(full) : []) {
    const code = shown.slice(from, to)
    const lines = code === '' ? null : highlight(code, language)
    if (lines !== null) {
      const end = from + code.length
      tokens = [...cutTokens(tokens, 0, from), ...joinLines(lines, config), ...cutTokens(tokens, end, Infinity)]
    }
  }
  return <Text>{drawTokens(pen, tokens)}</Text>
}

/** A code block on the editor's background, or null for one left to the engine. */
export const drawCodeBlock = (pen: Pen, code: string, language: string, copy?: Copy): JSX.Element | null => {
  const { config } = pen
  if (code.trim() === '' || !isDrawable(code) || isTooLong(code.split('\n'), config)) {
    return null
  }
  const lines = readTokens(expandTabs(code, config.tabWidth), language, config)
  if (lines === null) {
    return null
  }
  const { Box, Button, Text } = pen.table
  return (
    <Box flexDirection="column" {...paint(config.codeBackground)} paddingX={1}>
      {copy === undefined ? null : (
        <Box flexDirection="row" justifyContent="space-between">
          <Text {...ink(config.quietColor)}>{language}</Text>
          <Button key={copy.key} label="copy" plain dimColor onPress={copy.onPress(code)} />
        </Box>
      )}
      {drawLines(pen, lines)}
    </Box>
  )
}

/** The tokens of a line, cut where its changed part starts and ends. */
const splitTokens = (line: readonly Token[], { from, to }: Change): { tokens: Token[]; isChanged: boolean }[] => {
  const parts = [
    { start: 0, end: from, isChanged: false },
    { start: from, end: to, isChanged: true },
    { start: to, end: Infinity, isChanged: false },
  ]
  return parts.map(({ start, end, isChanged }) => ({ tokens: cutTokens(line, start, end), isChanged }))
}

type LineLook = { mark: string; number: string | undefined; background?: string | undefined; part?: string | undefined }

const lineLook = (config: Config, kind: DiffLine['kind']): LineLook => {
  switch (kind) {
    case 'context':
      return { mark: ' ', number: config.quietColor }
    case 'added':
      return {
        mark: '+',
        number: config.successColor,
        background: config.addedBackground,
        part: config.addedPartBackground,
      }
    case 'removed':
      return {
        mark: '-',
        number: config.failureColor,
        background: config.removedBackground,
        part: config.removedPartBackground,
      }
  }
}

const drawNumbered = (pen: Pen, line: DiffLine, tokens: readonly Token[], digits: number): JSX.Element => {
  const { Box, Text } = pen.table
  const { background, mark, number, part } = lineLook(pen.config, line.kind)
  return (
    <Box flexDirection="row" {...paint(background)}>
      <Box flexShrink={0} width={digits + 3}>
        <Text {...ink(number)}>{`${String(line.number).padStart(digits)} ${mark} `}</Text>
      </Box>
      <Box flexGrow={1} flexShrink={1}>
        <Text>
          {line.change === undefined
            ? drawTokens(pen, tokens)
            : splitTokens(tokens, line.change).flatMap(({ isChanged, tokens: cut }) =>
                drawTokens(pen, cut, isChanged ? part : undefined),
              )}
        </Text>
      </Box>
    </Box>
  )
}

/** An edit's changed lines, or null for one left to the engine. */
export const drawDiff = (pen: Pen, diff: Diff, language: string): JSX.Element | null => {
  const { config } = pen
  const { Box, Text } = pen.table
  if (isTooLong(diff.hunks.flat().map(line => line.text), config)) {
    return null
  }
  const before = readTokens(diff.before.join('\n'), language, config)
  const after = readTokens(diff.after.join('\n'), language, config)
  if (before === null || after === null) {
    return null
  }
  const digits = Math.max(...diff.hunks.flat().map(line => String(line.number).length))
  return (
    <Box flexDirection="column">
      {diff.hunks.flatMap((hunk, index) => [
        ...(index === 0 ? [] : [<Text {...ink(config.quietColor)}>{'⋯'.padStart(digits)}</Text>]),
        ...hunk.map(line => drawNumbered(pen, line, (line.side === 'before' ? before : after)[line.index] ?? [], digits)),
      ])}
    </Box>
  )
}

/** The first lines of a new file, numbered, or null for one left to the engine. */
export const drawFile = (pen: Pen, lines: readonly string[], language: string): JSX.Element | null => {
  const { config } = pen
  if (isTooLong(lines, config)) {
    return null
  }
  const tokens = readTokens(expandTabs(lines.join('\n'), config.tabWidth), language, config)
  if (tokens === null) {
    return null
  }
  const { Box } = pen.table
  const digits = String(lines.length).length
  return (
    <Box flexDirection="column">
      {tokens.map((line, index) =>
        drawNumbered(pen, { kind: 'context', number: index + 1, text: '', side: 'after', index }, line, digits),
      )}
    </Box>
  )
}

const markerOf = (config: Config, { depth, isDone, marker }: ListItem): { marker: string; color: string | undefined } => {
  if (isDone === undefined) {
    const bullet = depth === 0 ? config.bulletSymbol : config.nestedBulletSymbol
    return { marker: marker === '' ? bullet : marker, color: config.markerColor }
  }
  return isDone
    ? { marker: config.doneSymbol, color: config.successColor }
    : { marker: config.openSymbol, color: config.quietColor }
}

export const drawBlock = (pen: Pen, block: Block, copy?: Copy): JSX.Element => {
  const { config } = pen
  const { Box, Markdown, Text } = pen.table

  switch (block.kind) {
    case 'source':
      return <Markdown text={block.source} />
    case 'code':
      return (
        (config.drawCode ? drawCodeBlock(pen, block.code, block.language, copy) : null) ?? (
          <Markdown text={block.source} />
        )
      )
    case 'heading':
      return (
        <Text {...ink(headingColor(config, block.level))} weight="bold" underline={block.level === 1}>
          {plainText(block.spans)}
        </Text>
      )
    case 'paragraph':
      return <Text {...ink(config.textColor)}>{drawSpans(pen, block.spans)}</Text>
    case 'list':
      return (
        <Box flexDirection="column">
          {block.items.map(item => {
            const { color, marker } = markerOf(config, item)
            return (
              <Box flexDirection="row" paddingLeft={item.depth * 2}>
                <Box flexShrink={0} width={marker.length + 1}>
                  <Text {...ink(color)}>{marker}</Text>
                </Box>
                <Box flexGrow={1} flexShrink={1}>
                  <Text {...ink(config.textColor)}>{drawSpans(pen, item.spans)}</Text>
                </Box>
              </Box>
            )
          })}
        </Box>
      )
  }
}
