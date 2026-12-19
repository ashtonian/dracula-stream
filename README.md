# dracula-stream

Draws Claude Code's stream in the colors VS Code gives its Dracula theme: shell commands, code blocks, diffs, your prompts and Claude's replies. Tables, charts and diagrams are drawn in the terminal too. Every color and part [can be changed](#config), and there is [a matching theme for Codex](#codex).

![Claude Code finds and fixes a bug: commands, a diff, then a reply with a table and a bar chart](docs/demo.gif)

![A reply with a table, a flowchart, a bar chart and a pie chart](docs/reply.png)

![A warning box, task boxes and code in Rust, C++ and SQL](docs/code.png)

![Shell commands whose embedded JavaScript, SQL and Python have their own colors](docs/commands.png)

## Install

At the prompt of a terminal session:

```text
/plugin install dracula-stream --marketplace ashtonian/dracula-stream
```

Or from a shell:

```sh
claude plugin install dracula-stream --marketplace ashtonian/dracula-stream
```

This also installs [prismantis](https://github.com/NahumLitvin/prismantis) (MIT, by Nahum Litvin), which draws the tables, charts, diagrams and math. It comes from its own release, pinned by SHA-256 in [marketplace.json](.claude-plugin/marketplace.json). Claude Code turns dracula-stream off while prismantis is missing or disabled.

Then give prismantis the same colors, and leave prompts, replies and commands to dracula-stream:

```sh
claude plugin install prismantis@dracula-stream --config theme=dracula \
  --config promptStyle=off --config replyStyle=off --config toolRows=false
```

For the rest of Claude Code's interface, use a Dracula theme such as [dracula/claude-code](https://github.com/dracula/claude-code).

## What it draws

- **Commands:** colored as shell. A script inside one (`python3 -c`, `node -e`, SQL, a heredoc) has its own language's colors.
- **Code blocks and diffs:** 69 languages, listed in [languages.mjs](highlighter/languages.mjs), colored by VS Code's own grammars and Dracula theme through [Shiki](https://shiki.style).
- **Prompts and output:** what you type is yellow, a command's output is grey and its errors are red.
- **Replies:** a purple bar beside white text, with colored headings, bold, inline code, links, paths, numbers, list markers and task boxes. A line closes each turn.
- **Copy buttons:** on code blocks, in the fullscreen layout.

## Config

Every color, symbol, length and part can be set, in a file, in the environment or both.

**The file** is `~/.claude/dracula-stream.json`, or the one `DRACULA_STREAM_CONFIG` names. It holds only what you want to change:

```json
{
  "$schema": "https://raw.githubusercontent.com/ashtonian/dracula-stream/main/config.schema.json",
  "purple": "#cba6f7",
  "barColor": "pink",
  "promptBackground": "none",
  "outputLines": 10,
  "showCopyButtons": false
}
```

The `$schema` line is optional. With it, editors such as VS Code complete the names and check the values.

**The environment** has a variable for each option, named after it: `barColor` is `DRACULA_STREAM_BAR_COLOR`. A variable wins over the file, so it suits one session:

```sh
DRACULA_STREAM_OUTPUT_LINES=50 claude
DRACULA_STREAM_ENABLED=false claude    # Claude Code's own look
```

Changes apply in a new session, or in this one after `/reload-plugins`. A value that can't be used is named in a notice, and its default is used.

<!-- options: made by scripts/options.mjs -->

#### Palette

Changing one of these changes everything drawn in it, code included.

| Option | Default | What it is |
| --- | --- | --- |
| `foreground` | `#f8f8f2` | Code without a color of its own |
| `background` | `#282a36` | What the backgrounds of changed lines are mixed with. Set it to your terminal’s |
| `backgroundDark` | `#21222c` | Behind code blocks |
| `backgroundLight` | `#343746` | Behind your prompts |
| `comment` | `#6272a4` | Comments in code, and quiet marks |
| `muted` | `#8f9abb` | Command output |
| `red` | `#ff5555` | Errors and removed lines |
| `orange` | `#ffb86c` | Bold text, and parameters in code |
| `yellow` | `#f1fa8c` | Prompts, and strings in code |
| `green` | `#50fa7b` | Success, added lines, and functions in code |
| `cyan` | `#8be9fd` | Links, paths, and types in code |
| `purple` | `#bd93f9` | The bar beside replies, and numbers |
| `pink` | `#ff79c6` | Titles, tool names, and keywords in code |

#### Colors

Each is a hex color, the name of a palette color, or `none` for the terminal’s own.

| Option | Default | What it is |
| --- | --- | --- |
| `barColor` | `purple` | The bar beside a reply |
| `textColor` | `none` | A reply’s plain text |
| `titleColor` | `pink` | Headings of level 1 |
| `sectionColor` | `purple` | Headings of level 2 |
| `subsectionColor` | `cyan` | Headings of level 3 and below |
| `strongColor` | `orange` | Bold text |
| `emphasisColor` | `yellow` | Italic text |
| `inlineCodeColor` | `green` | Inline code |
| `linkColor` | `cyan` | Links |
| `numberColor` | `purple` | Numbers in text |
| `pathColor` | `cyan` | Paths in text and in tool rows |
| `markerColor` | `pink` | List markers |
| `promptColor` | `yellow` | What you type |
| `promptMarkColor` | `pink` | The mark before a prompt |
| `promptBackground` | `backgroundLight` | Behind a prompt |
| `toolColor` | `pink` | A tool’s name |
| `argumentColor` | `yellow` | What a tool is given, other than a path or a command |
| `outputColor` | `muted` | Command output, and the mark of a running tool |
| `successColor` | `green` | The mark of a finished tool, ticked tasks, and counts of added lines |
| `failureColor` | `red` | The mark of a failed tool, error output, and counts of removed lines |
| `quietColor` | `comment` | Line numbers, counts of hidden lines, and open tasks |
| `dividerColor` | `comment` | The line that closes a turn |
| `codeBackground` | `backgroundDark` | Behind a code block |
| `addedBackground` | `green` at 12.5% over `background` | Behind an added line |
| `addedPartBackground` | `green` at 12.5% over `addedBackground` | Behind the part of an added line that differs |
| `removedBackground` | `red` at 31% over `background` | Behind a removed line |
| `removedPartBackground` | `red` at 31% over `removedBackground` | Behind the part of a removed line that differs |

#### Parts

Turning a `draw` option off leaves that part to Claude Code.

| Option | Default | What it is |
| --- | --- | --- |
| `enabled` | `true` | Off leaves everything to Claude Code and prismantis |
| `drawReplies` | `true` | Claude’s replies |
| `drawPrompts` | `true` | Your prompts |
| `drawTools` | `true` | The row that names a tool and what it was given |
| `drawOutput` | `true` | The output of shell commands |
| `drawEdits` | `true` | The diffs of edits, and new files |
| `drawCode` | `true` | Code blocks |
| `drawPictures` | `true` | Tables, quotes, charts and diagrams, through prismantis |
| `showBar` | `true` | The bar beside a reply |
| `showDivider` | `true` | The line that closes a turn |
| `showCopyButtons` | `true` | Copy buttons on code blocks, in the fullscreen layout |
| `colorNumbersAndPaths` | `true` | Numbers and paths in plain text |
| `colorEmbeddedCode` | `true` | Scripts inside shell commands, in their own language’s colors |

#### Lengths

| Option | Default | What it is |
| --- | --- | --- |
| `commandLines` | `2` | Lines of a shell command shown (1 to 200) |
| `commandCharacters` | `160` | Characters of a shell command or other argument shown (20 to 20000) |
| `outputLines` | `3` | Rows of output shown before ctrl+o (1 to 1000) |
| `newFileLines` | `10` | Lines of a new file shown before ctrl+o (1 to 1000) |
| `longestCode` | `400` | Lines of the longest code or diff to color (1 to 2000) |
| `tabWidth` | `4` | Columns of a tab in code (1 to 16) |

#### Symbols

One character each.

| Option | Default | What it is |
| --- | --- | --- |
| `promptSymbol` | `❯` | Before a prompt |
| `toolSymbol` | `⏺` | Before a tool’s name |
| `outputSymbol` | `⎿` | Before a tool’s output |
| `bulletSymbol` | `•` | Before a list item |
| `nestedBulletSymbol` | `–` | Before an item of a nested list |
| `doneSymbol` | `✓` | A ticked task |
| `openSymbol` | `☐` | An open task |
| `dividerSymbol` | `─` | What the line that closes a turn is made of |

<!-- /options -->

### prismantis

Tables, charts and diagrams have prismantis's own options, set in `/plugin`. These are the ones that matter here:

| Option | Type | prismantis default | Use | Why |
| --- | --- | --- | --- | --- |
| `theme` | string | `catppuccin-mocha` | `dracula` | The same colors as the rest |
| `promptStyle` | string | `bubble` | `off` | dracula-stream draws prompts |
| `replyStyle` | string | `auto` | `off` | dracula-stream draws replies |
| `toolRows` | boolean | `true` | `false` | dracula-stream draws commands and edits |
| `diagramHints` | boolean | `true` | `false`, if you like | Its note to Claude adds about 630 tokens to each prompt. Off, Claude draws fewer diagrams unless you ask |
| `issueHint` | boolean | `true` | `false`, if you like | Its note has Claude offer to file issues on prismantis |

## Codex

![Codex fixes the same bug in the same colors](docs/codex.gif)

Codex has no mods, so it gets a theme file. It colors commands, code, diffs, headings, bold, inline code, links, list markers and table headers.

1. Save the theme:

   ```sh
   mkdir -p ~/.codex/themes
   curl -fsSL -o ~/.codex/themes/dracula-stream.tmTheme \
     https://raw.githubusercontent.com/ashtonian/dracula-stream/main/codex/dracula-stream.tmTheme
   ```

2. Pick it in `~/.codex/config.toml`:

   ```toml
   [tui]
   theme = "dracula-stream"
   ```

To have it in your own colors, set them in [the config](#config) and run this in a clone of this repository, with Node 24. It reads the same file and variables, and writes the theme to `~/.codex/themes`, or to `themes` under `CODEX_HOME`:

```sh
node codex/install.mjs
```

Codex has no setting for the rest: your prompts keep its own background, command output stays dim, the dots beside commands are your terminal's red and green, and replies have no bar. It draws tables and flowcharts itself, but not bar charts. A script inside a command is colored as one string.

## External dependencies

- **Claude Code** with mods. Built and tested on 2.1.353, in the terminal.
- **prismantis** 0.55.1, installed with it.
- **Shiki**, its grammars and VS Code's Oniguruma engine are bundled in `hooks/`, with their licences in [LICENSE.shiki](hooks/LICENSE.shiki) and [NOTICE](hooks/languages/NOTICE).
- **The Dracula theme for VS Code** gives the code its colors, in `hooks/highlighter.mjs` and `codex/`. Its licence is [LICENSE.dracula](LICENSE.dracula).
- **Codex** 0.179.0 is what the Codex theme was tested on.

## API

None for other mods. It calls one thing from another mod: `$.prismantis.markdown`, declared in [types/index.d.ts](types/index.d.ts).

## Limits

- Only the terminal is drawn, not the desktop app or VS Code.
- A block takes its colors once it is complete. Text still streaming has Claude Code's own look.
- In the fullscreen layout, text that names a file keeps Claude Code's look, so the path stays clickable.
- Code over 400 lines (`longestCode`), or in a language that isn't bundled, keeps Claude Code's look. So does any markdown neither mod can read with certainty.
- Claude Code also keeps drawing calls it folds into one line (reads, searches), errors, output that has colors of its own, and the call rows of the `ctrl+o` view.
- The first C++ block of a session takes about 2 s to color, and resuming a session that has one about 5 s. Other languages take at most 0.25 s the first time.
- In a resumed session your earlier prompts are white, because Claude Code no longer says who wrote them.

## Security

The mod only draws. It makes no network calls, runs no programs and writes no files. It reads its config file, its own `DRACULA_STREAM_` variables, `HOME`, `CLAUDE_CONFIG_DIR`, the session's folder and Claude Code's settings, and writes the clipboard when you press a copy button. The stored conversation and token use don't change. `claude plugin validate .` lists every call it makes.

`codex/install.mjs` runs only when you run it. It reads the same config and writes one file, the theme.

prismantis is separate code with its own access; read [its repository](https://github.com/NahumLitvin/prismantis) before installing.

## Troubleshooting

There is nothing to run or monitor. If replies lose their colors:

1. Run `claude plugin list`. If prismantis is missing or disabled, run `claude plugin install prismantis@dracula-stream` or `claude plugin enable prismantis@dracula-stream`.
2. Run `claude plugin validate <folder>` on the installed copy. An error there means this Claude Code version changed something the mod uses.
3. Run `claude --debug` and look for `dracula-stream` in the log. A skipped hook is named there with the reason. `starting onig.wasm` there means only C++ lost its colors.

If a setting does nothing, run `/reload-plugins` and watch the line under the prompt: it names an option or value that can't be used, and a config file that can't be read. A `DRACULA_STREAM_` variable wins over the file.

If Codex keeps its own colors, check that the name under `[tui]` in `config.toml` is the theme file's name without `.tmTheme`.

To remove both:

```sh
claude plugin uninstall dracula-stream@dracula-stream
claude plugin uninstall prismantis@dracula-stream
claude plugin marketplace remove dracula-stream
```

## Development

```sh
claude --plugin-dir .      # a session with this copy; prismantis must be installed
claude plugin test .
claude plugin validate .
```

`hooks/highlighter.mjs`, `hooks/languages/` and `hooks/onig.wasm` are generated from Shiki, because a mod can't import packages. A grammar is loaded when its language first appears. Only C++ needs `onig.wasm`, VS Code's own regular expression engine; JavaScript's starts faster and gives the rest the same colors. The build refuses a grammar whose licence doesn't allow a copy, which leaves out `nginx` and `glsl`.

To add a language, add it to [languages.mjs](highlighter/languages.mjs) and run this with Node 24:

```sh
cd highlighter
npm ci --ignore-scripts
npm run build
npm run check    # compares every language with VS Code's engine
```

To add or change an option, edit [options.ts](hooks/options.ts), then write the files made from it: the environment reader, the schema, this README's tables and the Codex theme. CI fails while one is out of date.

```sh
node scripts/options.mjs
```

To move prismantis to a new release, change `version`, the URL and `sha256` together in [marketplace.json](.claude-plugin/marketplace.json).

| Path | What it holds |
| --- | --- |
| `hooks/register.tsx` | The hooks: which parts of the stream the mod draws |
| `hooks/draw.tsx` | The drawing of replies, code, commands and diffs |
| `hooks/markdown.ts` | Splitting a reply into blocks and finding paths and numbers |
| `hooks/embedded.ts` | Finding scripts inside shell commands |
| `hooks/engine.ts` | Starting VS Code's regular expression engine, for C++ |
| `hooks/calls.ts`, `hooks/diff.ts` | Reading tool calls and edits |
| `hooks/options.ts` | Every option: its kind, default and description |
| `hooks/config.ts`, `hooks/resolve.ts` | Reading the config, and working out each value from the variable, the file and the default |
| `hooks/environment.ts`, `config.schema.json` | Made from the options by `scripts/options.mjs` |
| `codex/` | The Codex theme, and what makes and installs it |
| `highlighter/` | The build and check of the bundled highlighter |

## License

MIT. The bundled grammars, Shiki and the Dracula theme keep their own licences.
