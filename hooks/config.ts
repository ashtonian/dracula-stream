import type { EngineInterface } from 'claude-code'

import { readEnvironment } from './environment.js'
import { resolveConfig } from './resolve.js'
import type { Config } from './resolve.js'

const NOTICE_MS = 15_000

// Declared functions: Claude Code follows `$` into another file only through one.
async function readFile($: EngineInterface): Promise<{ file: unknown; problems: string[] }> {
  const [named, folder, home] = await Promise.all([
    $.env.get('DRACULA_STREAM_CONFIG'),
    $.env.get('CLAUDE_CONFIG_DIR'),
    $.env.get('HOME'),
  ])
  const path = named?.replace(/^~(?=\/)/, home ?? '~') || `${folder || `${home ?? '~'}/.claude`}/dracula-stream.json`
  try {
    if (!(await $.fs.exists(path))) {
      return { file: {}, problems: named ? [`there is no file ${path}`] : [] }
    }
    return { file: JSON.parse(await $.fs.read(path)) as unknown, problems: [] }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return { file: {}, problems: [`reading ${path}: ${reason}`] }
  }
}

async function read($: EngineInterface): Promise<Config> {
  const [{ file, problems }, variables] = await Promise.all([readFile($), readEnvironment($)])
  const reading = resolveConfig(file, variables)
  const found = [...problems, ...reading.problems]
  for (const problem of found) {
    $.ui.log(`config: ${problem}`, { to: 'debug' })
  }
  if (found.length > 0) {
    const more = found.length === 1 ? '' : ` (and ${found.length - 1} more)`
    // Keyed, since Claude Code can load a mod twice as a session starts.
    $.ui.toast(`dracula-stream: ${found[0]}${more}`, { place: 'bar', key: 'config', timeoutMs: NOTICE_MS })
  }
  return reading.config
}

let config: Promise<Config> | undefined

/** The config, read once each time the mod loads. */
export async function loadConfig($: EngineInterface): Promise<Config> {
  config ??= read($)
  try {
    return await config
  } catch (error) {
    $.ui.log(`config: ${error instanceof Error ? error.message : String(error)}`, { to: 'debug' })
    return resolveConfig({}).config
  }
}
