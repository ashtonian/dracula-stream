import type { ButtonProps, EngineInterface, PromptOrigin, Register, RenderElement } from 'claude-code'

import {
  expandTabs, isDrawable, isRecord, languageOf, readCall, readCommand, readOutput, shortenCommand, shortenOutput, shortenPath,
} from './calls.js'
import { readCreated, readDiff } from './diff.js'
import { loadConfig } from './config.js'
import { drawBlock, drawCodeBlock, drawCommand, drawDiff, drawFile, ink, paint } from './draw.js'
import { findEmbedded } from './embedded.js'
import { prepareLanguages } from './engine.js'
import { readBlocks } from './markdown.js'
import type { Block } from './markdown.js'

// One drawing holds 100000 characters; a reply near that is left to the engine.
const LONGEST_REPLY = 60_000
// The side bar and the space after it.
const GUTTER = 2
// Claude Code shortens a longer prompt itself.
const LONGEST_PROMPT = 4_000
// At this prompt, or in another of the person's windows on this session.
const TYPED: ReadonlySet<PromptOrigin['kind']> = new Set(['composer', 'bridge'] as const)
// What stands left of a tool's output.
const markResult = (symbol: string): string => `  ${symbol}  `
const OUTPUT_TAB = 8
const PATH = /[\w.~-]*\/[\w./~-]+|\b[\w-]+\.[a-z]{1,5}:\d+/i
// Fences that hold a picture, which the prismantis mod draws.
const PICTURES: ReadonlySet<string> = new Set(['mermaid', 'figure', 'math', 'latex', 'tex'])

/** A table, quote or picture as prismantis draws it, or null without that mod. */
const drawRich = async ($: EngineInterface, text: string, columns: number): Promise<RenderElement | null> => {
  try {
    return (await $.prismantis!.markdown({ surface: 'terminal', text, columns })) ?? null
  } catch {
    return null
  }
}

// A press on a copy button, which takes a click: only the fullscreen layout has those.
const copyOf =
  ($: EngineInterface) =>
  (text: string): ButtonProps['onPress'] =>
  async press => {
    const { isCopied } = await $.ui.copy({ text, surface: press.surface })
    await $.ui.toast(isCopied ? 'Copied' : 'Could not copy here')
  }

export const register: Register = on => {
  on('ui.render', { component: 'AssistantMessage', surface: 'terminal' }, async ($, e, next) => {
    const { text, isSummary } = e.props
    const config = await loadConfig($)
    if (!config.drawReplies || isSummary === true || text.trim() === '' || text.length > LONGEST_REPLY) {
      return next(e)
    }

    const table = $.ui.resolve(e)
    const { Box } = table
    const gutter = config.showBar ? GUTTER : 0
    const read = readBlocks(text)
    const languages = read.flatMap(block => (block.kind === 'code' ? [block.language] : []))
    const [proseWidth] = await Promise.all([
      $.settings.read({ key: 'maxProseWidth' }),
      prepareLanguages($, languages),
    ])
    const room = (e.viewport?.columns ?? 80) - gutter
    const width = typeof proseWidth === 'number' && proseWidth < room ? proseWidth : undefined
    // In the fullscreen layout a click on a path opens the file, which only the
    // engine's own Markdown does.
    const isClickable = e.viewport?.isFullscreen === true
    const hasCopy = isClickable && config.showCopyButtons
    const blocks = await Promise.all(
      read.map(async (block): Promise<{ block: Block; rich: RenderElement | null }> => {
        const { source } = block
        const isRich = block.kind === 'source' || (block.kind === 'code' && PICTURES.has(block.language))
        if (isRich && config.drawPictures) {
          return { block, rich: await drawRich($, source, room) }
        }
        const isOpened = isClickable && block.kind !== 'code' && PATH.test(source)
        return { block: isOpened ? { kind: 'source', source } : block, rich: null }
      }),
    )

    return (
      <Box flexDirection="column" marginTop={1} paddingLeft={gutter}>
        {config.showBar ? (
          <Box position="absolute" top={0} bottom={0} left={0} width={1} {...paint(config.barColor)} />
        ) : null}
        {blocks.map(({ block, rich }, index) => {
          const isTight = index === 0 || blocks[index - 1]?.block.kind === 'heading'
          return (
            <Box
              flexDirection="column"
              marginTop={isTight ? 0 : 1}
              {...(block.kind === 'source' || block.kind === 'code' || width === undefined ? {} : { width })}
            >
              {rich ?? drawBlock({ table, config }, block, hasCopy ? { key: `copy-${index}`, onPress: copyOf($) } : undefined)}
            </Box>
          )
        })}
      </Box>
    )
  })

  on('ui.render', { component: 'TurnDuration', surface: 'terminal' }, async ($, e, next) => {
    const [line, config] = await Promise.all([next(e), loadConfig($)])
    if (!config.showDivider || e.props.waitingFor !== undefined) {
      return line
    }
    const { Box, Text } = $.ui.resolve(e)
    const columns = e.viewport?.columns ?? 80

    return (
      <Box flexDirection="column">
        {line}
        <Text {...ink(config.dividerColor)} wrap="clip">
          {config.dividerSymbol.repeat(Math.max(1, columns - 1))}
        </Text>
      </Box>
    )
  })

  on('ui.render', { component: 'UserMessage', surface: 'terminal' }, async ($, e, next) => {
    const { from, origin, task, text } = e.props
    const config = await loadConfig($)
    const isTyped = task === undefined && from === undefined && TYPED.has(origin.kind)
    if (!config.drawPrompts || !isTyped || text.trim() === '' || text.length > LONGEST_PROMPT || !isDrawable(text)) {
      return next(e)
    }
    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="row" marginTop={1} {...paint(config.promptBackground)}>
        <Box flexShrink={0} width={GUTTER}>
          <Text {...ink(config.promptMarkColor)} weight="bold">
            {config.promptSymbol}
          </Text>
        </Box>
        <Box flexGrow={1} flexShrink={1}>
          <Text {...ink(config.promptColor)}>{text}</Text>
        </Box>
      </Box>
    )
  })

  // A block that closes while the reply is still streaming.
  on('ui.render', { component: 'CodeBlock', surface: 'terminal' }, async ($, e, next) => {
    const { isClosed, language, source } = e.props
    const config = await loadConfig($)
    if (!config.drawCode || !isClosed) {
      return next(e)
    }
    await prepareLanguages($, [language])
    const hasCopy = e.viewport?.isFullscreen === true && config.showCopyButtons
    const copy = hasCopy ? { key: 'copy', onPress: copyOf($) } : undefined
    return drawCodeBlock({ table: $.ui.resolve(e), config }, source, language, copy) ?? next(e)
  })

  on('ui.render', { component: 'ToolUse', surface: 'terminal' }, async ($, e, next) => {
    const { input, isErrored, isExpanded, isInterrupted, isRunning, tool } = e.props
    const config = await loadConfig($)
    // A row unfolded from a group holds the call's output too, and nothing here
    // tells it from a row whose output is drawn below it.
    if (!config.drawTools || isInterrupted || isExpanded === true) {
      return next(e)
    }
    const table = $.ui.resolve(e)
    const { Box, Link, Text } = table
    let name = tool
    let detail: JSX.Element

    if (tool === 'Bash') {
      const command = readCommand(input)
      if (command === null) {
        return next(e)
      }
      const embedded = config.colorEmbeddedCode ? findEmbedded(command) : []
      await prepareLanguages($, embedded.map(({ language }) => language))
      detail = drawCommand({ table, config }, command)
    } else {
      const call = readCall(tool, input)
      const { argument = '', path = '' } = call ?? {}
      if (call === null || argument + path === '' || !isDrawable(argument + path)) {
        return next(e)
      }
      name = call.name
      if (path === '') {
        detail = <Text {...ink(config.argumentColor)}>{shortenCommand(argument, config)}</Text>
      } else {
        const [folder, home] = await Promise.all([$.session.cwd(), $.env.get('HOME')])
        detail = (
          <Text {...ink(config.pathColor)}>
            <Link href={`file://${encodeURI(path)}`}>{shortenPath(path, folder, home)}</Link>
          </Text>
        )
      }
    }
    const ended = isErrored ? config.failureColor : config.successColor

    return (
      <Box flexDirection="row" marginTop={1}>
        <Box flexShrink={0} width={GUTTER}>
          <Text {...ink(isRunning ? config.outputColor : ended)}>{config.toolSymbol}</Text>
        </Box>
        <Box flexShrink={0}>
          <Text {...ink(config.toolColor)} weight="bold">
            {name}{' '}
          </Text>
        </Box>
        <Box flexGrow={1} flexShrink={1}>
          {detail}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'ToolResult', surface: 'terminal', props: { tool: 'Bash' } }, async ($, e, next) => {
    const { isErrored, isExpanded, output } = e.props
    const config = await loadConfig($)
    const result = isErrored || !config.drawOutput ? null : readOutput(output)
    if (result === null || result.stdout.length + result.stderr.length > LONGEST_REPLY) {
      return next(e)
    }
    const { Box, Text } = $.ui.resolve(e)
    const mark = markResult(config.outputSymbol)
    const width = Math.max(20, (e.viewport?.columns ?? 80) - mark.length - 1)

    const drawStream = (text: string, color: string | undefined): JSX.Element | null => {
      if (text === '') {
        return null
      }
      if (isExpanded === true) {
        return <Text {...ink(color)}>{text}</Text>
      }
      const { hidden, shown } = shortenOutput(text, width, config.outputLines)
      const count = result.isPartial ? 'more' : `+${hidden} lines`
      return (
        <Box flexDirection="column">
          <Text {...ink(color)}>{shown.join('\n')}</Text>
          {hidden === 0 ? null : <Text {...ink(config.quietColor)}>… {count} (ctrl+o to expand)</Text>}
        </Box>
      )
    }

    return (
      <Box flexDirection="row">
        <Box flexShrink={0} width={mark.length}>
          <Text {...ink(config.quietColor)}>{mark}</Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          {drawStream(expandTabs(result.stdout, OUTPUT_TAB), config.outputColor)}
          {drawStream(expandTabs(result.stderr, OUTPUT_TAB), config.failureColor)}
          {result.notice === '' ? null : <Text {...ink(config.quietColor)}>{result.notice}</Text>}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'ToolResult', surface: 'terminal', props: { tool: ['Edit', 'Write'] } }, async ($, e, next) => {
    const { isErrored, isExpanded, output } = e.props
    const config = await loadConfig($)
    if (!config.drawEdits || isErrored || !isRecord(output) || typeof output.filePath !== 'string') {
      return next(e)
    }
    const table = $.ui.resolve(e)
    const { Box, Text } = table
    const pen = { table, config }
    const mark = markResult(config.outputSymbol)
    const language = languageOf(output.filePath)
    await prepareLanguages($, [language])
    const created = readCreated(output)
    const diff = created === null ? readDiff(output) : null
    const shown = isExpanded === true ? created : (created?.slice(0, config.newFileLines) ?? null)
    const body = shown === null ? diff && drawDiff(pen, diff, language) : drawFile(pen, shown, language)
    if (body === null) {
      return next(e)
    }
    const count = (lines: number): string => `${lines} ${lines === 1 ? 'line' : 'lines'}`
    const hidden = (created?.length ?? 0) - (shown?.length ?? 0)

    return (
      <Box flexDirection="row">
        <Box flexShrink={0} width={mark.length}>
          <Text {...ink(config.quietColor)}>{mark}</Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Text {...ink(config.outputColor)}>
            {diff === null || diff.added > 0 ? (
              <Text {...ink(config.successColor)}>{`+${count(diff?.added ?? created?.length ?? 0)}`}</Text>
            ) : null}
            {diff !== null && diff.added > 0 && diff.removed > 0 ? '  ' : null}
            {diff !== null && diff.removed > 0 ? (
              <Text {...ink(config.failureColor)}>{`-${count(diff.removed)}`}</Text>
            ) : null}
          </Text>
          {body}
          {hidden === 0 ? null : <Text {...ink(config.quietColor)}>{`… +${count(hidden)} (ctrl+o to expand)`}</Text>}
        </Box>
      </Box>
    )
  })
}
