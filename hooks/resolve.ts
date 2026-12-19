// Reads the options that a file and the environment give. Node runs this file as
// it is (scripts/codex-theme.mjs), so its imports name .ts files.
import { OPTIONS, variableOf } from './options.ts'
import type { Mix, Option, OptionName } from './options.ts'

type Options = typeof OPTIONS

type ValueOf<O extends Option> = O extends { kind: 'switch' }
  ? boolean
  : O extends { kind: 'count' }
    ? number
    : O extends { kind: 'color' }
      ? string | undefined
      : string

/** Every option's value. A color is hex, or undefined for the terminal's own. */
export type Config = { readonly [Name in OptionName]: ValueOf<Options[Name]> } & {
  /** What to draw instead of each color of the highlighter's theme. */
  readonly syntax: ReadonlyMap<string, string>
}

export type Reading = { config: Config; problems: string[] }

type Variables = Readonly<Partial<Record<OptionName, string | undefined>>>

const NAMES = Object.keys(OPTIONS) as OptionName[]
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const SWITCHES: Readonly<Record<string, boolean>> = {
  true: true, on: true, yes: true, 1: true, false: false, off: false, no: false, 0: false,
}
const NONE = 'none'
// The highlighter's theme has two colors a hair from a palette color.
const NEAR_PALETTE = { '#e9f284': 'yellow', '#8be9fe': 'cyan' } as const
// As the config file may name its schema, for an editor.
const SCHEMA_KEY = '$schema'

const isOption = (name: string): name is OptionName => Object.hasOwn(OPTIONS, name)

const isPaletteName = (name: string): name is OptionName => isOption(name) && OPTIONS[name].kind === 'palette'

const longHex = (hex: string): string => {
  const digits = hex.slice(1).toLowerCase()
  return `#${digits.length === 3 ? digits.replace(/./g, digit => digit + digit) : digits}`
}

const channelsOf = (hex: string): number[] =>
  [1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16))

const hexOf = (channels: readonly number[]): string =>
  `#${channels.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`

/** A given value as the option holds it, or what is wrong with it. */
const parse = (option: Option, value: unknown): { value: string | number | boolean } | { problem: string } => {
  const text = typeof value === 'string' ? value.trim() : value
  switch (option.kind) {
    case 'palette':
      return typeof text === 'string' && HEX.test(text)
        ? { value: longHex(text) }
        : { problem: 'is not a color like "#bd93f9"' }
    case 'color':
      if (typeof text === 'string' && HEX.test(text)) {
        return { value: longHex(text) }
      }
      return typeof text === 'string' && (text === NONE || isPaletteName(text))
        ? { value: text }
        : { problem: 'is not a color like "#bd93f9", a palette color like "purple", or "none"' }
    case 'switch': {
      const read = typeof text === 'string' ? SWITCHES[text.toLowerCase()] : text
      return typeof read === 'boolean' ? { value: read } : { problem: 'is not true or false' }
    }
    case 'count': {
      const read = typeof text === 'string' && text !== '' ? Number(text) : text
      const isCount = typeof read === 'number' && Number.isInteger(read) && read >= option.least && read <= option.most
      return isCount ? { value: read } : { problem: `is not a whole number from ${option.least} to ${option.most}` }
    }
    case 'symbol': {
      const isOne = typeof text === 'string' && [...text].length === 1 && !/\p{C}/u.test(text)
      return isOne ? { value: text } : { problem: 'is not one character' }
    }
  }
}

/** The options a config file and the environment give, the environment first. */
export const resolveConfig = (file: unknown, variables: Variables = {}): Reading => {
  const problems: string[] = []
  const given = new Map<OptionName, string | number | boolean>()
  const take = (name: OptionName, label: string, value: unknown): void => {
    const read = parse(OPTIONS[name], value)
    if ('value' in read) {
      given.set(name, read.value)
    } else {
      problems.push(`${label}: ${JSON.stringify(value)} ${read.problem}`)
    }
  }

  if (typeof file !== 'object' || file === null || Array.isArray(file)) {
    problems.push('the config file does not hold a JSON object')
  } else {
    for (const [name, value] of Object.entries(file)) {
      if (isOption(name)) {
        take(name, name, value)
      } else if (name !== SCHEMA_KEY) {
        problems.push(`${name}: there is no such option`)
      }
    }
  }
  for (const name of NAMES) {
    const value = variables[name]
    if (value !== undefined && value.trim() !== '') {
      take(name, variableOf(name), value)
    }
  }

  const valueOf = (name: OptionName): string | number | boolean | Mix => {
    const option: Option = OPTIONS[name]
    return given.get(name) ?? option.default
  }
  // Rounded only at the end, since one mix can lie over another.
  const channelsFor = (name: OptionName): number[] | undefined => {
    const value = valueOf(name)
    if (typeof value === 'object') {
      const over = channelsFor(value.over as OptionName) ?? channelsFor('background') ?? []
      const color = channelsFor(value.color as OptionName) ?? over
      return over.map((under, index) => under + ((color[index] ?? under) - under) * value.share)
    }
    const color = String(value)
    if (color === NONE) {
      return undefined
    }
    return isPaletteName(color) ? channelsFor(color) : channelsOf(color)
  }
  const colorOf = (name: OptionName): string | undefined => {
    const channels = channelsFor(name)
    return channels === undefined ? undefined : hexOf(channels)
  }

  const syntax = new Map<string, string>()
  for (const name of NAMES.filter(isPaletteName)) {
    const color = colorOf(name)
    const usual = String(OPTIONS[name].default)
    if (color !== undefined && color !== usual) {
      syntax.set(usual, color)
    }
  }
  for (const [near, name] of Object.entries(NEAR_PALETTE)) {
    const color = syntax.get(OPTIONS[name].default)
    if (color !== undefined) {
      syntax.set(near, color)
    }
  }

  const isEnabled = valueOf('enabled')
  const values = NAMES.map(name => {
    const option: Option = OPTIONS[name]
    const isColor = option.kind === 'color' || option.kind === 'palette'
    if (option.kind === 'switch') {
      return [name, isEnabled && valueOf(name)]
    }
    return [name, isColor ? colorOf(name) : valueOf(name)]
  })
  return { config: { ...(Object.fromEntries(values) as Omit<Config, 'syntax'>), syntax }, problems }
}
