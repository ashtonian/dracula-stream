// The Codex theme: VS Code's Dracula rules for code (dracula.json), and the same
// colors as the mod's for what Codex's renderer looks up by scope.
import { readFileSync } from 'node:fs'

const RULES = JSON.parse(readFileSync(new URL('dracula.json', import.meta.url), 'utf8'))

/** The scopes Codex takes each color of its own drawing from, by option. */
const roles = config => [
  [['markup.heading.1.markdown'], { foreground: config.titleColor }],
  [['markup.heading.2.markdown'], { foreground: config.sectionColor }],
  [['markup.heading.markdown'], { foreground: config.subsectionColor }],
  [['markup.bold.markdown'], { foreground: config.strongColor }],
  [['markup.italic.markdown'], { foreground: config.emphasisColor }],
  [['markup.inline.raw.string.markdown', 'markup.raw.inline.markdown'], { foreground: config.inlineCodeColor }],
  [['markup.underline.link.markdown'], { foreground: config.linkColor }],
  [
    ['markup.list.numbered.markdown', 'markup.list.unnumbered.markdown', 'markup.list.bullet.markdown'],
    { foreground: config.markerColor },
  ],
  // A grammar gives those scopes to the whole item, so its text is set back.
  [['markup.list meta.paragraph'], { foreground: config.foreground }],
  [['markup.inserted', 'diff.inserted'], { foreground: config.successColor, background: config.addedBackground }],
  [['markup.deleted', 'diff.deleted'], { foreground: config.failureColor, background: config.removedBackground }],
  [['codex.accent'], { foreground: config.barColor }],
  [['codex.secondary'], { foreground: config.pathColor }],
  [['codex.info'], { foreground: config.linkColor }],
  [['codex.success'], { foreground: config.successColor }],
  [['codex.warning'], { foreground: config.strongColor }],
  [['codex.danger'], { foreground: config.failureColor }],
]

// Codex colors code with Sublime Text's grammars. These are the scopes that
// VS Code's rules miss there, in the color VS Code gives the same code.
const sublime = config => [
  [
    ['variable.function', 'source.go support.function', 'source.ts support.function', 'source.tsx support.function'],
    { foreground: config.green },
  ],
  [
    ['source.shell variable.parameter', 'source.shell punctuation.definition.parameter'],
    { foreground: config.purple, fontStyle: '' },
  ],
  [['storage.type.keyword'], { foreground: config.pink }],
]

const escape = text => text.replace(/[&<>]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[sign])

const entry = (name, value) => `<key>${name}</key><string>${escape(value)}</string>`

const rule = (scopes, settings) => {
  const entries = Object.entries(settings).filter(([, value]) => value !== undefined)
  if (entries.length === 0) {
    return ''
  }
  const values = entries.map(([name, value]) => entry(name, value)).join('')
  return `\t\t<dict>${entry('scope', scopes.join(', '))}<key>settings</key><dict>${values}</dict></dict>\n`
}

/** The theme as a .tmTheme file, in the colors of a config (hooks/resolve.ts). */
export const codexTheme = config => {
  const recolor = color => color && (config.syntax.get(color.toLowerCase()) ?? color.toLowerCase())
  const rules = [
    ...RULES.map(({ scope, settings }) => [
      [scope].flat(),
      { foreground: recolor(settings.foreground), fontStyle: settings.fontStyle },
    ]),
    ...sublime(config),
    ...roles(config),
  ]
  const base = { foreground: config.foreground, background: config.background, caret: config.foreground }
  const general = Object.entries(base).map(([name, value]) => entry(name, value)).join('')
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<!-- Made by dracula-stream (codex/theme.mjs). Code colors: the Dracula theme for VS Code, Copyright (c) 2016 Dracula Theme, MIT. -->
<plist version="1.0">
<dict>
	${entry('name', 'dracula-stream')}
	<key>settings</key>
	<array>
		<dict><key>settings</key><dict>${general}</dict></dict>
${rules.map(([scopes, settings]) => rule(scopes, settings)).join('')}	</array>
</dict>
</plist>
`
}
