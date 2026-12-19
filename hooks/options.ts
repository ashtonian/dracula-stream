// Every option of the mod: the one list that the config file's schema, the
// environment reader and the README's tables are made from (scripts/options.mjs).

export type Option =
  /** `default` is a hex color, the name of a palette color, `none` or a mix of two. */
  | { kind: 'color'; default: string | Mix; about: string }
  | { kind: 'palette'; default: string; about: string }
  | { kind: 'switch'; default: boolean; about: string }
  | { kind: 'count'; default: number; least: number; most: number; about: string }
  | { kind: 'symbol'; default: string; about: string }

/** `color` laid over the color of option `over`, `share` of it showing. */
export type Mix = { color: string; over: string; share: number }

// How much VS Code's Dracula theme shows of its diff colors over a line.
const ADDED = 0.125
const REMOVED = 0.31

export const OPTIONS = {
  enabled: { kind: 'switch', default: true, about: 'Off leaves everything to Claude Code and prismantis' },

  foreground: { kind: 'palette', default: '#f8f8f2', about: 'Code without a color of its own' },
  background: { kind: 'palette', default: '#282a36', about: 'What the backgrounds of changed lines are mixed with. Set it to your terminal’s' },
  backgroundDark: { kind: 'palette', default: '#21222c', about: 'Behind code blocks' },
  backgroundLight: { kind: 'palette', default: '#343746', about: 'Behind your prompts' },
  comment: { kind: 'palette', default: '#6272a4', about: 'Comments in code, and quiet marks' },
  muted: { kind: 'palette', default: '#8f9abb', about: 'Command output' },
  red: { kind: 'palette', default: '#ff5555', about: 'Errors and removed lines' },
  orange: { kind: 'palette', default: '#ffb86c', about: 'Bold text, and parameters in code' },
  yellow: { kind: 'palette', default: '#f1fa8c', about: 'Prompts, and strings in code' },
  green: { kind: 'palette', default: '#50fa7b', about: 'Success, added lines, and functions in code' },
  cyan: { kind: 'palette', default: '#8be9fd', about: 'Links, paths, and types in code' },
  purple: { kind: 'palette', default: '#bd93f9', about: 'The bar beside replies, and numbers' },
  pink: { kind: 'palette', default: '#ff79c6', about: 'Titles, tool names, and keywords in code' },

  barColor: { kind: 'color', default: 'purple', about: 'The bar beside a reply' },
  textColor: { kind: 'color', default: 'none', about: 'A reply’s plain text' },
  titleColor: { kind: 'color', default: 'pink', about: 'Headings of level 1' },
  sectionColor: { kind: 'color', default: 'purple', about: 'Headings of level 2' },
  subsectionColor: { kind: 'color', default: 'cyan', about: 'Headings of level 3 and below' },
  strongColor: { kind: 'color', default: 'orange', about: 'Bold text' },
  emphasisColor: { kind: 'color', default: 'yellow', about: 'Italic text' },
  inlineCodeColor: { kind: 'color', default: 'green', about: 'Inline code' },
  linkColor: { kind: 'color', default: 'cyan', about: 'Links' },
  numberColor: { kind: 'color', default: 'purple', about: 'Numbers in text' },
  pathColor: { kind: 'color', default: 'cyan', about: 'Paths in text and in tool rows' },
  markerColor: { kind: 'color', default: 'pink', about: 'List markers' },
  promptColor: { kind: 'color', default: 'yellow', about: 'What you type' },
  promptMarkColor: { kind: 'color', default: 'pink', about: 'The mark before a prompt' },
  promptBackground: { kind: 'color', default: 'backgroundLight', about: 'Behind a prompt' },
  toolColor: { kind: 'color', default: 'pink', about: 'A tool’s name' },
  argumentColor: { kind: 'color', default: 'yellow', about: 'What a tool is given, other than a path or a command' },
  outputColor: { kind: 'color', default: 'muted', about: 'Command output, and the mark of a running tool' },
  successColor: { kind: 'color', default: 'green', about: 'The mark of a finished tool, ticked tasks, and counts of added lines' },
  failureColor: { kind: 'color', default: 'red', about: 'The mark of a failed tool, error output, and counts of removed lines' },
  quietColor: { kind: 'color', default: 'comment', about: 'Line numbers, counts of hidden lines, and open tasks' },
  dividerColor: { kind: 'color', default: 'comment', about: 'The line that closes a turn' },
  codeBackground: { kind: 'color', default: 'backgroundDark', about: 'Behind a code block' },
  addedBackground: { kind: 'color', default: { color: 'green', over: 'background', share: ADDED }, about: 'Behind an added line' },
  addedPartBackground: { kind: 'color', default: { color: 'green', over: 'addedBackground', share: ADDED }, about: 'Behind the part of an added line that differs' },
  removedBackground: { kind: 'color', default: { color: 'red', over: 'background', share: REMOVED }, about: 'Behind a removed line' },
  removedPartBackground: { kind: 'color', default: { color: 'red', over: 'removedBackground', share: REMOVED }, about: 'Behind the part of a removed line that differs' },

  drawReplies: { kind: 'switch', default: true, about: 'Claude’s replies' },
  drawPrompts: { kind: 'switch', default: true, about: 'Your prompts' },
  drawTools: { kind: 'switch', default: true, about: 'The row that names a tool and what it was given' },
  drawOutput: { kind: 'switch', default: true, about: 'The output of shell commands' },
  drawEdits: { kind: 'switch', default: true, about: 'The diffs of edits, and new files' },
  drawCode: { kind: 'switch', default: true, about: 'Code blocks' },
  drawPictures: { kind: 'switch', default: true, about: 'Tables, quotes, charts and diagrams, through prismantis' },
  showBar: { kind: 'switch', default: true, about: 'The bar beside a reply' },
  showDivider: { kind: 'switch', default: true, about: 'The line that closes a turn' },
  showCopyButtons: { kind: 'switch', default: true, about: 'Copy buttons on code blocks, in the fullscreen layout' },
  colorNumbersAndPaths: { kind: 'switch', default: true, about: 'Numbers and paths in plain text' },
  colorEmbeddedCode: { kind: 'switch', default: true, about: 'Scripts inside shell commands, in their own language’s colors' },

  commandLines: { kind: 'count', default: 2, least: 1, most: 200, about: 'Lines of a shell command shown' },
  commandCharacters: { kind: 'count', default: 160, least: 20, most: 20_000, about: 'Characters of a shell command or other argument shown' },
  outputLines: { kind: 'count', default: 3, least: 1, most: 1_000, about: 'Rows of output shown before ctrl+o' },
  newFileLines: { kind: 'count', default: 10, least: 1, most: 1_000, about: 'Lines of a new file shown before ctrl+o' },
  longestCode: { kind: 'count', default: 400, least: 1, most: 2_000, about: 'Lines of the longest code or diff to color' },
  tabWidth: { kind: 'count', default: 4, least: 1, most: 16, about: 'Columns of a tab in code' },

  promptSymbol: { kind: 'symbol', default: '❯', about: 'Before a prompt' },
  toolSymbol: { kind: 'symbol', default: '⏺', about: 'Before a tool’s name' },
  outputSymbol: { kind: 'symbol', default: '⎿', about: 'Before a tool’s output' },
  bulletSymbol: { kind: 'symbol', default: '•', about: 'Before a list item' },
  nestedBulletSymbol: { kind: 'symbol', default: '–', about: 'Before an item of a nested list' },
  doneSymbol: { kind: 'symbol', default: '✓', about: 'A ticked task' },
  openSymbol: { kind: 'symbol', default: '☐', about: 'An open task' },
  dividerSymbol: { kind: 'symbol', default: '─', about: 'What the line that closes a turn is made of' },
} as const satisfies Record<string, Option>

export type OptionName = keyof typeof OPTIONS

/** `barColor` as the environment has it: `DRACULA_STREAM_BAR_COLOR`. */
export const variableOf = (name: string): string =>
  `DRACULA_STREAM_${name.replace(/[A-Z]/g, letter => `_${letter}`).toUpperCase()}`
