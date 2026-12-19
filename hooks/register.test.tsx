import type { On } from 'claude-code'
import { describe, expect, mock, test } from 'claude-code/testing'

import { readBlocks, readSpans, splitAccents } from './markdown.js'
import { findChange, readDiff } from './diff.js'
import { findEmbedded } from './embedded.js'
import { expandTabs, languageOf, readCall, readOutput, shortenCommand, shortenOutput, shortenPath } from './calls.js'
import { resolveConfig } from './resolve.js'
import { readEnvironment } from './environment.js'
import { OPTIONS, variableOf } from './options.js'
import type { Option } from './options.js'

const LENGTH = { commandLines: 2, commandCharacters: 160 }

describe('readBlocks', () => {
  test('splits headings, paragraphs and lists', () => {
    const blocks = readBlocks('## Title\n\nBody text.\n\n- one\n- two\n  - nested')
    expect(blocks.map(block => block.kind)).toEqual(['heading', 'paragraph', 'list'])
    const list = blocks[2]
    expect(list?.kind === 'list' ? list.items.map(item => item.depth) : []).toEqual([0, 0, 1])
  })

  test('reads a line that is bold from end to end as a heading', () => {
    expect(readBlocks('**What changed**\n\nText.')[0]?.kind).toBe('heading')
  })

  test('numbers an ordered list from its first number', () => {
    const list = readBlocks('3. a\n3. b\n\n3. c')[0]
    expect(list?.kind === 'list' ? list.items.map(item => item.marker) : []).toEqual(['3.', '4.', '5.'])
  })

  for (const [name, source] of [
    ['an unclosed fence', '```\n- still code'],
    ['a table', '| a | b |\n|---|---|\n| 1 | 2 |'],
    ['a quote', '> quoted\n> text'],
    ['a rule', '---'],
    ['HTML', 'before <br> after'],
    ['an escape', 'a \\* b'],
    ['an unclosed code span', 'a `b'],
    ['a list item with a second paragraph', '- one\n\n  more'],
    ['a reference link', 'see [it][1]\n\n[1]: https://example.com'],
  ] as const) {
    test(`leaves ${name} to the engine whole`, () => {
      expect(readBlocks(source)).toEqual([{ kind: 'source', source }])
    })
  }

  test('reads a closed fence with its language and nothing inside it', () => {
    const source = '```go\nfunc main() {}\n\n# not a heading\n```'
    expect(readBlocks(source)).toEqual([
      { kind: 'code', language: 'go', code: 'func main() {}\n\n# not a heading', source },
    ])
  })

  test('joins neighbours it leaves to the engine', () => {
    const blocks = readBlocks('> quote\n\n| a |\n\nPlain.')
    expect(blocks.map(block => block.kind)).toEqual(['source', 'paragraph'])
  })
})

describe('readSpans', () => {
  test('reads nested inline markdown', () => {
    expect(readSpans('**Set `a`** to *b*')).toEqual([
      { kind: 'strong', spans: [{ kind: 'text', text: 'Set ' }, { kind: 'code', text: 'a' }] },
      { kind: 'text', text: ' to ' },
      { kind: 'emphasis', spans: [{ kind: 'text', text: 'b' }] },
    ])
  })

  test('keeps snake_case, globs and arithmetic as text', () => {
    const text = 'some_snake_case, 2 * 3 * 4, ~5 min'
    expect(readSpans(text)).toEqual([{ kind: 'text', text }])
  })

  test('ends a bare URL before its punctuation', () => {
    expect(readSpans('See https://example.com/a.')?.[1]).toEqual({
      kind: 'link',
      href: 'https://example.com/a',
      spans: [{ kind: 'text', text: 'https://example.com/a' }],
    })
  })
})

const REPLY = {
  plugin: 'dracula-stream',
  component: 'AssistantMessage',
  requestId: 'reply',
} as const

test('draws inline code and bold in their Dracula colors', async ($, on) => {
  on('settings.read', () => ({ value: {} }))
  const ui = await $.ui.mount({
    ...REPLY,
    surface: 'terminal',
    props: { text: 'Run `make` **now**.', isFirstOfReply: true },
  })
  expect((await ui.find({ type: 'Text', text: /^make$/ }))?.props.color).toBe('#50fa7b')
  expect((await ui.find({ type: 'Text', text: /^now$/ }))?.props.color).toBe('#ffb86c')
  await ui.unmount()
})

test('leaves a summary to the engine', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount({
    ...REPLY,
    surface: 'terminal',
    props: { text: 'A summary.', isFirstOfReply: true, isSummary: true },
  })
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeDefined()
  await ui.unmount()
})

test('leaves a path to the engine where a click on it opens the file', async ($, on) => {
  on('settings.read', () => ({ value: {} }))
  for (const isFullscreen of [true, false]) {
    const ui = await $.ui.mount({
      ...REPLY,
      surface: 'terminal',
      viewport: { columns: 100, rows: 40, isFullscreen },
      props: { text: 'See `internal/sync/batch.go:88`.', isFirstOfReply: true },
    })
    expect(await ui.findAll({ type: 'Markdown' })).toHaveLength(isFullscreen ? 1 : 0)
    await ui.unmount()
  }
})

describe('shell rows', () => {
  test('hides rows only when that saves room', () => {
    expect(shortenOutput('1\n2\n3\n4', 80, 3)).toEqual({ shown: ['1', '2', '3', '4'], hidden: 0 })
    expect(shortenOutput('1\n2\n3\n4\n5', 80, 3)).toEqual({ shown: ['1', '2', '3'], hidden: 2 })
    expect(shortenOutput('abcdef', 4, 3).shown).toEqual(['abcd', 'ef'])
  })

  test('shortens a command to two lines', () => {
    expect(shortenCommand('a\nb\nc', LENGTH)).toBe('a\nb…')
    expect(shortenCommand('a\nb', LENGTH)).toBe('a\nb')
  })

  for (const [name, output] of [
    ['no output', { stdout: '', stderr: '' }],
    ['an image', { stdout: 'data', stderr: '', isImage: true }],
    ['a background task', { stdout: 'x', stderr: '', backgroundTaskId: 'b1' }],
    ['output with its own colors', { stdout: '\u001b[31mred\u001b[0m', stderr: '' }],
    ['another shape', 'text'],
  ] as const) {
    test(`leaves ${name} to the engine`, () => {
      expect(readOutput(output)).toBe(null)
    })
  }
})

test('draws a command and its output in different colors', async $ => {
  const call = { plugin: 'dracula-stream', requestId: 't1', surface: 'terminal' } as const
  const row = await $.ui.mount({
    ...call,
    component: 'ToolUse',
    props: {
      tool_use_id: 't1',
      tool: 'Bash',
      input: { command: 'seq 9' },
      isRunning: false,
      isErrored: false,
      isInterrupted: false,
    },
  })
  expect((await row.find({ type: 'Text', text: /^seq$/ }))?.props.color).toBe('#50FA7B')
  await row.unmount()

  const result = await $.ui.mount({
    ...call,
    component: 'ToolResult',
    props: {
      tool_use_id: 't1',
      tool: 'Bash',
      output: { stdout: '1\n2\n3\n4\n5\n', stderr: '' },
      isErrored: false,
    },
  })
  expect((await result.find({ type: 'Text', text: /^1\n2\n3$/ }))?.props.color).toBe('#8f9abb')
  expect(await result.find({ type: 'Text', text: /\+2 lines/ })).toBeDefined()
  await result.unmount()
})

test('colors a typed prompt and leaves a notification to the engine', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  for (const kind of ['composer', 'task-notification'] as const) {
    const ui = await $.ui.mount({
      plugin: 'dracula-stream',
      component: 'UserMessage',
      requestId: kind,
      surface: 'terminal',
      props: { text: 'do it', origin: { kind }, isExpanded: false },
    })
    const typed = await ui.find({ type: 'Text', text: /^do it$/ })
    expect(typed?.props.color).toBe(kind === 'composer' ? '#f1fa8c' : undefined)
    await ui.unmount()
  }
})

test('draws a code block in the colors VS Code gives it', async ($, on) => {
  on('settings.read', () => ({ value: {} }))
  const code = 'func main() {\n\treturn\n}\n'.repeat(100).trimEnd()
  const reply = await $.ui.mount({
    ...REPLY,
    surface: 'terminal',
    props: { text: `Text.\n\n\`\`\`go\n${code}\n\`\`\``, isFirstOfReply: true },
  })
  expect((await reply.find({ type: 'Text', text: /^func$/ }))?.props.color).toBe('#FF79C6')
  await reply.unmount()

  const streamed = await $.ui.mount({
    plugin: 'dracula-stream',
    component: 'CodeBlock',
    requestId: 'block',
    surface: 'terminal',
    props: { language: 'go', source: code, isClosed: true },
  })
  expect((await streamed.find({ type: 'Text', text: /^func$/ }))?.props.color).toBe('#FF79C6')
  await streamed.unmount()
})

describe('tool calls', () => {
  test('names a call and its subject', () => {
    expect(readCall('Edit', { file_path: '/a/b', old_string: 'x' })).toEqual({ name: 'Update', path: '/a/b' })
    expect(readCall('mcp__docs__find', { query: 'a', limit: 2 })).toEqual({
      name: 'docs · find',
      argument: 'query: "a", limit: 2',
    })
    expect(readCall('Agent', {})).toBe(null)
  })

  test('shortens a path inside the session folder or the home folder', () => {
    expect(shortenPath('/h/p/a.go', '/h/p', '/h')).toBe('a.go')
    expect(shortenPath('/h/q/a.go', '/h/p', '/h')).toBe('~/q/a.go')
    expect(shortenPath('/h/pa.go', '/h/p', undefined)).toBe('/h/pa.go')
  })

  test('expands tabs to their stops', () => {
    expect(expandTabs('a\tb\n\tc', 4)).toBe('a   b\n    c')
  })
})

describe('diffs', () => {
  const output = {
    filePath: '/a/b.go',
    originalFile: '/*\none\n*/\nfunc a() {\n\treturn "one"\n}\n',
    structuredPatch: [
      { oldStart: 4, oldLines: 3, newStart: 4, newLines: 4, lines: [' func a() {', '-  return "one"', '+  return "two"', '+  // b', ' }'] },
    ],
  }

  test('numbers the lines of both sides', () => {
    const diff = readDiff(output)
    expect(diff?.hunks[0]?.map(line => [line.kind, line.number, line.text])).toEqual([
      ['context', 4, 'func a() {'],
      ['removed', 5, '  return "one"'],
      ['added', 5, '  return "two"'],
      ['added', 6, '  // b'],
      ['context', 7, '}'],
    ])
    expect([diff?.added, diff?.removed, diff?.before.length, diff?.after.length]).toEqual([2, 1, 6, 7])
    expect(diff?.hunks[0]?.map(line => line.change !== undefined)).toEqual([false, true, true, false, false])
  })

  test('marks the words that differ, unless most of the line does', () => {
    expect(findChange('fmt.Println("one")', 'fmt.Println("once")')).toEqual({
      before: { from: 13, to: 16 },
      after: { from: 13, to: 17 },
    })
    expect(findChange('return nil', 'if err != nil {')).toBe(null)
  })

  test('names a language by extension or file name', () => {
    expect([languageOf('/a/b.go'), languageOf('/a/Dockerfile'), languageOf('/a.b/Makefile')]).toEqual([
      'go', 'dockerfile', 'makefile',
    ])
  })

  const RESULT = { plugin: 'dracula-stream', component: 'ToolResult', requestId: 'edit', surface: 'terminal' } as const

  test('draws an edit in the colors VS Code gives its code', async $ => {
    const result = await $.ui.mount({ ...RESULT, props: { tool_use_id: 'edit', tool: 'Edit', output, isErrored: false } })
    expect((await result.find({ type: 'Text', text: /^return$/ }))?.props.color).toBe('#FF79C6')
    expect(await result.find({ type: 'Text', text: /^\+2 lines$/ })).toBeDefined()
    expect(await result.find({ type: 'Text', text: /^-1 line$/ })).toBeDefined()
    await result.unmount()
  })

  test('shows the first lines of a new file and counts the rest', async $ => {
    const content = 'package a\n'.repeat(14)
    const created = { type: 'create', filePath: '/a/b.go', content, structuredPatch: [], originalFile: null }
    const props = { tool_use_id: 'edit', tool: 'Write', output: created, isErrored: false }
    const result = await $.ui.mount({ ...RESULT, props })
    expect(await result.find({ type: 'Text', text: /^… \+4 lines/ })).toBeDefined()
    await result.unmount()
  })
})

describe('findEmbedded', () => {
  for (const [name, command, expected] of [
    ['a one-line script', `python3 -c 'print(1)' | cat`, [['python', 'print(1)']]],
    ['a script behind a wrapper', `FOO=1 uv run python -c "print(1)"`, [['python', 'print(1)']]],
    ['a program given as the first argument', `ls | awk -F, '{ print $1 }'`, [['awk', '{ print $1 }']]],
    ['a query', `psql -h db -c 'select 1' && echo 'select 2'`, [['sql', 'select 1']]],
    ['a heredoc to an interpreter', `python3 - <<'EOF' | head\nprint("a; b")\nEOF\necho done`, [['python', 'print("a; b")\n']]],
    ['a heredoc to a file', `cat > a/b.go <<EOF\npackage a\nEOF`, [['go', 'package a\n']]],
    ['an indented closing mark', `python3 <<-EOF\n\tprint(1)\n\tEOF`, [['python', '\tprint(1)\n']]],
    ['a heredoc that is cut short', `node <<EOF\nlet a = 1`, [['typescript', 'let a = 1']]],
    ['two commands', `node -e 'a()'; ruby -e 'b'`, [['typescript', 'a()'], ['ruby', 'b']]],
    ['a shell variable in double quotes', `python3 -c "print($x)"`, []],
    ['a plain string', `echo 'python3 -c x' "a"`, []],
    ['a heredoc of text', `cat <<EOF\nhello\nEOF`, []],
    ['an unclosed quote', `python3 -c 'print(1)`, []],
  ] as const) {
    test(`reads ${name}`, () => {
      const found = findEmbedded(command).map(({ from, language, to }) => [language, command.slice(from, to)])
      expect(found).toEqual(expected as unknown as string[][])
    })
  }
})

describe('splitAccents', () => {
  for (const [text, expected] of [
    ['cut 41.2 s to 12.8 s, -69%', ['number 41.2 s', 'number 12.8 s', 'number -69%']],
    ['in ~/.claude and ./a/b.ts:12.', ['path ~/.claude', 'path ./a/b.ts:12']],
    ['see internal/sync/batch.go:88', ['path internal/sync/batch.go:88']],
    ['at 14:05, $1,200 or 8 GB', ['number 14:05', 'number $1,200', 'number 8 GB']],
    ['and/or v2 sha256 x86-64 C++17 3rd', []],
  ] as const) {
    test(`reads "${text}"`, () => {
      const parts = splitAccents(text)
      expect(parts.map(part => part.text).join('')).toBe(text)
      const found = parts.filter(part => part.kind !== 'plain').map(part => `${part.kind} ${part.text}`)
      expect(found).toEqual([...expected] as string[])
    })
  }
})

test('reads the boxes of a task list', () => {
  const list = readBlocks('- [x] one\n- [ ] two\n- three')[0]
  expect(list?.kind === 'list' ? list.items.map(item => item.isDone) : []).toEqual([true, false, undefined])
})

test('copies a code block where a click can press its button', async ($, on) => {
  on('settings.read', () => ({ value: {} }))
  const copied: string[] = []
  on('ui.copy', (_, e) => {
    copied.push(e.text)
    return { value: { isCopied: true } }
  })
  on('ui.toast', () => ({ value: undefined }))
  for (const isFullscreen of [true, false]) {
    const ui = await $.ui.mount({
      ...REPLY,
      surface: 'terminal',
      viewport: { columns: 100, rows: 40, isFullscreen },
      props: { text: '```go\nreturn 1\n```', isFirstOfReply: true },
    })
    expect(await ui.findAll({ type: 'Button' })).toHaveLength(isFullscreen ? 1 : 0)
    if (isFullscreen) {
      await ui.press({ key: 'copy-0' })
    }
    await ui.unmount()
  }
  expect(copied).toEqual(['return 1'])
})

test('draws a table with prismantis when it is installed, else with the engine', async ($, on) => {
  on('settings.read', () => ({ value: {} }))
  const ui = await $.ui.mount({
    ...REPLY,
    surface: 'terminal',
    props: { text: '| a | b |\n|---|---|\n| 1 | 2 |', isFirstOfReply: true },
  })
  expect(await ui.findAll({ type: 'Markdown' })).toHaveLength(1)
  await ui.unmount()
})

describe('resolveConfig', () => {
  test('draws in Dracula when nothing is set', () => {
    const { config, problems } = resolveConfig({})
    expect(problems).toEqual([])
    expect(config.syntax.size).toBe(0)
    expect(config).toMatchObject({
      barColor: '#bd93f9', titleColor: '#ff79c6', sectionColor: '#bd93f9', subsectionColor: '#8be9fd',
      strongColor: '#ffb86c', emphasisColor: '#f1fa8c', inlineCodeColor: '#50fa7b', linkColor: '#8be9fd',
      numberColor: '#bd93f9', pathColor: '#8be9fd', markerColor: '#ff79c6', promptColor: '#f1fa8c',
      promptMarkColor: '#ff79c6', promptBackground: '#343746', toolColor: '#ff79c6', argumentColor: '#f1fa8c',
      outputColor: '#8f9abb', successColor: '#50fa7b', failureColor: '#ff5555', quietColor: '#6272a4',
      dividerColor: '#6272a4', codeBackground: '#21222c', foreground: '#f8f8f2',
      // What VS Code's Dracula theme mixes for a changed line and the part that differs.
      addedBackground: '#2d443f', addedPartBackground: '#315b46',
      removedBackground: '#6b3740', removedPartBackground: '#994146',
    })
    expect(config.textColor).toBe(undefined)
  })

  test('takes a palette color into everything drawn in it', () => {
    const { config } = resolveConfig({ green: '#0f0', yellow: '#ffee00', background: '#000000' })
    expect([config.successColor, config.inlineCodeColor, config.promptColor]).toEqual(['#00ff00', '#00ff00', '#ffee00'])
    expect(config.addedBackground).toBe('#002000')
    expect(config.syntax.get('#50fa7b')).toBe('#00ff00')
    expect([config.syntax.get('#f1fa8c'), config.syntax.get('#e9f284')]).toEqual(['#ffee00', '#ffee00'])
  })

  test('reads a color as hex, as a name of the palette or as none', () => {
    const { config, problems } = resolveConfig({ barColor: 'pink', linkColor: '#ABC', promptBackground: 'none' })
    expect([config.barColor, config.linkColor, config.promptBackground]).toEqual(['#ff79c6', '#aabbcc', undefined])
    expect(problems).toEqual([])
  })

  test('puts the environment before the file', () => {
    const { config } = resolveConfig(
      { outputLines: 10, showBar: true, toolSymbol: '*' },
      { outputLines: '50', showBar: 'off', toolSymbol: '' },
    )
    expect([config.outputLines, config.showBar, config.toolSymbol]).toEqual([50, false, '*'])
  })

  test('turns every part off with enabled', () => {
    const { config } = resolveConfig({ enabled: false, drawReplies: true })
    expect([config.drawReplies, config.drawPrompts, config.showDivider]).toEqual([false, false, false])
  })

  for (const [name, file, problem] of [
    ['a color', { barColor: 'purpel' }, 'barColor: "purpel" is not a color'],
    ['a palette color that names another', { pink: 'purple' }, 'pink: "purple" is not a color'],
    ['a switch', { showBar: 'maybe' }, 'showBar: "maybe" is not true or false'],
    ['a length', { outputLines: 0 }, 'outputLines: 0 is not a whole number from 1 to 1000'],
    ['a symbol', { toolSymbol: '=>' }, 'toolSymbol: "=>" is not one character'],
    ['an unknown option', { barColour: 'pink' }, 'barColour: there is no such option'],
    ['a list', [], 'the config file does not hold a JSON object'],
  ] as const) {
    test(`names ${name} it can't use and keeps the default`, () => {
      const { config, problems } = resolveConfig(file)
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain(problem)
      expect(config).toEqual(resolveConfig({}).config)
    })
  }
})

test('reads a variable for every option', async () => {
  const names = Object.keys(OPTIONS)
  const variables = new Map(names.map(name => [variableOf(name), name]))
  const engine = { env: { get: (name: string) => Promise.resolve(variables.get(name)) } }
  expect(variableOf('barColor')).toBe('DRACULA_STREAM_BAR_COLOR')
  expect(await readEnvironment(engine as never)).toEqual(Object.fromEntries(names.map(name => [name, name])))
})

test('every default is a value its option takes', () => {
  const given = Object.entries<Option>(OPTIONS).filter(([, option]) => typeof option.default !== 'object')
  const { config, problems } = resolveConfig(Object.fromEntries(given.map(([name, option]) => [name, option.default])))
  expect(problems).toEqual([])
  expect(config).toEqual(resolveConfig({}).config)
})

describe('a config file', () => {
  const PROMPT = { ...REPLY, component: 'UserMessage', surface: 'terminal' } as const
  const typed = { text: 'hello', origin: { kind: 'composer' } } as const

  const keep = (on: On, path: string, text: string): string[] => {
    const toasts: string[] = []
    on('settings.read', () => ({ value: {} }))
    on('fs.exists', (_, e) => ({ value: e.path === path }))
    on('fs.read', () => ({ value: text }))
    on('ui.log', () => ({ value: undefined }))
    on('ui.toast', (_, e) => {
      toasts.push(String(e.text))
      return { value: undefined }
    })
    return toasts
  }

  test('in the home folder changes what is drawn', async ($, on) => {
    mock.env(on, { HOME: '/home/me' })
    const toasts = keep(on, '/home/me/.claude/dracula-stream.json', '{"titleColor":"green","showBar":false}')
    const ui = await $.ui.mount({ ...REPLY, surface: 'terminal', props: { text: '# Title', isFirstOfReply: true } })
    expect((await ui.find({ type: 'Text', text: /^Title$/ }))?.props.color).toBe('#50fa7b')
    const boxes = await ui.findAll({ type: 'Box' })
    expect(boxes.filter(box => box.props.position === 'absolute')).toHaveLength(0)
    expect(toasts).toEqual([])
    await ui.unmount()
  })

  test('named by a variable is read there, and its mistakes are shown once', async ($, on) => {
    mock.env(on, { HOME: '/home/me', DRACULA_STREAM_CONFIG: '~/look.json' })
    const toasts = keep(on, '/home/me/look.json', '{"promptColor":"purpel","promptSymbol":">"}')
    for (const requestId of ['one', 'two']) {
      const ui = await $.ui.mount({ ...PROMPT, requestId, props: typed as never })
      expect((await ui.find({ type: 'Text', text: /^hello$/ }))?.props.color).toBe('#f1fa8c')
      expect(await ui.find({ type: 'Text', text: /^>$/ })).toBeDefined()
      await ui.unmount()
    }
    expect(toasts).toHaveLength(1)
    expect(toasts[0]).toContain('promptColor: "purpel" is not a color')
  })

  test('that is not JSON leaves the defaults and says so', async ($, on) => {
    mock.env(on, { HOME: '/home/me' })
    const toasts = keep(on, '/home/me/.claude/dracula-stream.json', '{"promptColor":')
    const ui = await $.ui.mount({ ...PROMPT, props: typed as never })
    expect((await ui.find({ type: 'Text', text: /^hello$/ }))?.props.color).toBe('#f1fa8c')
    expect(toasts[0]).toContain('reading /home/me/.claude/dracula-stream.json')
    await ui.unmount()
  })

  test('can leave a part to Claude Code', async ($, on) => {
    mock.env(on, { HOME: '/home/me', DRACULA_STREAM_DRAW_PROMPTS: 'false' })
    keep(on, '', '')
    on('ui.render', (inner, e) => {
      const { Text } = inner.ui.resolve(e)
      return <Text>engine</Text>
    })
    const ui = await $.ui.mount({ ...PROMPT, props: typed as never })
    expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
    await ui.unmount()
  })
})
