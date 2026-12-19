// Writes the Codex theme in the colors of your config, the file and the
// environment that the Claude Code mod reads, to Codex's themes folder.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { OPTIONS, variableOf } from '../hooks/options.ts'
import { resolveConfig } from '../hooks/resolve.ts'
import { codexTheme } from './theme.mjs'

const env = process.env
const named = env.DRACULA_STREAM_CONFIG?.replace(/^~(?=\/)/, homedir())
const path = named || join(env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'dracula-stream.json')

const readConfig = async () => {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT' && !named) {
      return {}
    }
    throw new Error(`reading ${path}: ${error.message}`)
  }
}

const variables = Object.fromEntries(Object.keys(OPTIONS).map(name => [name, env[variableOf(name)]]))
const { config, problems } = resolveConfig(await readConfig(), variables)
for (const problem of problems) {
  console.error(`dracula-stream: ${problem}`)
}

const home = env.CODEX_HOME || join(homedir(), '.codex')
const target = join(home, 'themes', 'dracula-stream.tmTheme')
await mkdir(join(home, 'themes'), { recursive: true })
await writeFile(target, codexTheme(config))
console.log(`wrote ${target}\nCodex draws with it once config.toml has, under [tui]:\ntheme = "dracula-stream"`)
