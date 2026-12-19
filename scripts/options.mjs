// Writes what is made from hooks/options.ts: the environment reader, the config
// file's schema, the README's tables and the Codex theme. With --check, fails when one is stale.
import { readFile, writeFile } from 'node:fs/promises'

import { codexTheme } from '../codex/theme.mjs'
import { OPTIONS, variableOf } from '../hooks/options.ts'
import { resolveConfig } from '../hooks/resolve.ts'

const ROOT = new URL('../', import.meta.url)
const MADE_BY = 'Made from options.ts by scripts/options.mjs.'
const SCHEMA = 'https://raw.githubusercontent.com/ashtonian/dracula-stream/main/config.schema.json'
const HEX = '^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$'
const GROUPS = [
  ['Palette', 'Changing one of these changes everything drawn in it, code included.', ['palette']],
  ['Colors', 'Each is a hex color, the name of a palette color, or `none` for the terminal’s own.', ['color']],
  ['Parts', 'Turning a `draw` option off leaves that part to Claude Code.', ['switch']],
  ['Lengths', '', ['count']],
  ['Symbols', 'One character each.', ['symbol']],
]

const names = Object.keys(OPTIONS)
const paletteNames = names.filter(name => OPTIONS[name].kind === 'palette')

const describeDefault = ({ default: usual }) =>
  typeof usual === 'object' ? `\`${usual.color}\` at ${usual.share * 100}% over \`${usual.over}\`` : `\`${usual}\``

const schemaOf = option => {
  const about = { description: option.about }
  switch (option.kind) {
    case 'palette':
      return { ...about, type: 'string', pattern: HEX, default: option.default }
    case 'color': {
      const usual = typeof option.default === 'object' ? {} : { default: option.default }
      return { ...about, anyOf: [{ enum: [...paletteNames, 'none'] }, { type: 'string', pattern: HEX }], ...usual }
    }
    case 'switch':
      return { ...about, type: 'boolean', default: option.default }
    case 'count':
      return { ...about, type: 'integer', minimum: option.least, maximum: option.most, default: option.default }
    case 'symbol':
      return { ...about, type: 'string', minLength: 1, maxLength: 2, default: option.default }
  }
}

const schema = () => {
  const properties = { $schema: { type: 'string' } }
  for (const name of names) {
    properties[name] = schemaOf(OPTIONS[name])
  }
  const whole = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    $id: SCHEMA,
    title: 'dracula-stream',
    type: 'object',
    additionalProperties: false,
    properties,
  }
  return `${JSON.stringify(whole, null, 2)}\n`
}

const environment = () => {
  const reads = names.map(name => `    $.env.get('${variableOf(name)}'),\n`).join('')
  const fields = names.map((name, index) => `    ${name}: values[${index}],\n`).join('')
  return `// ${MADE_BY}
import type { EngineInterface } from 'claude-code'

import type { OptionName } from './options.js'

/** What the environment sets. Claude Code takes a variable's name only as a literal. */
export async function readEnvironment($: EngineInterface): Promise<Record<OptionName, string | undefined>> {
  const values = await Promise.all([
${reads}  ])
  return {
${fields}  }
}
`
}

const tables = () =>
  GROUPS.map(([title, note, kinds]) => {
    const rows = names
      .filter(name => kinds.includes(OPTIONS[name].kind))
      .map(name => {
        const option = OPTIONS[name]
        const range = option.kind === 'count' ? ` (${option.least} to ${option.most})` : ''
        return `| \`${name}\` | ${describeDefault(option)} | ${option.about}${range} |\n`
      })
    return `#### ${title}\n\n${note === '' ? '' : `${note}\n\n`}| Option | Default | What it is |\n| --- | --- | --- |\n${rows.join('')}`
  }).join('\n')

const START = '<!-- options: made by scripts/options.mjs -->\n'
const END = '<!-- /options -->'
const readme = text => {
  const start = text.indexOf(START)
  const end = text.indexOf(END)
  if (start < 0 || end < start) {
    throw new Error('README.md has no place for the options')
  }
  return `${text.slice(0, start + START.length)}\n${tables()}\n${text.slice(end)}`
}

const isCheck = process.argv.includes('--check')
const stale = []
const made = {
  'hooks/environment.ts': environment,
  'config.schema.json': schema,
  'README.md': readme,
  'codex/dracula-stream.tmTheme': () => codexTheme(resolveConfig({}).config),
}
for (const [path, make] of Object.entries(made)) {
  const url = new URL(path, ROOT)
  const before = await readFile(url, 'utf8').catch(() => '')
  const after = make(before)
  if (after !== before) {
    stale.push(path)
    if (!isCheck) {
      await writeFile(url, after)
    }
  }
}
if (isCheck && stale.length > 0) {
  console.error(`stale: ${stale.join(', ')}; run node scripts/options.mjs`)
  process.exitCode = 1
} else {
  console.log(`${names.length} options; ${stale.length === 0 ? 'all current' : `wrote ${stale.join(', ')}`}`)
}
