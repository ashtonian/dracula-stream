# dracula-stream

Draws Claude Code's stream in the colors VS Code gives its Dracula theme: shell commands, code blocks, diffs, your prompts and Claude's replies. Tables, charts and diagrams are drawn in the terminal too.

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

dracula-stream has no options. The colors are in [palette.ts](hooks/palette.ts). prismantis has its own, set in `/plugin`; these are the ones that matter here:

| Option | Type | prismantis default | Use | Why |
| --- | --- | --- | --- | --- |
| `theme` | string | `catppuccin-mocha` | `dracula` | The same colors as the rest |
| `promptStyle` | string | `bubble` | `off` | dracula-stream draws prompts |
| `replyStyle` | string | `auto` | `off` | dracula-stream draws replies |
| `toolRows` | boolean | `true` | `false` | dracula-stream draws commands and edits |
| `diagramHints` | boolean | `true` | `false`, if you like | Its note to Claude adds about 630 tokens to each prompt. Off, Claude draws fewer diagrams unless you ask |
| `issueHint` | boolean | `true` | `false`, if you like | Its note has Claude offer to file issues on prismantis |

## External dependencies

- **Claude Code** with mods. Built and tested on 2.1.353, in the terminal.
- **prismantis** 0.55.1, installed with it.
- **Shiki**, its grammars and VS Code's Oniguruma engine are bundled in `hooks/`, with their licences in [LICENSE.shiki](hooks/LICENSE.shiki) and [NOTICE](hooks/languages/NOTICE).

## API

None for other mods. It calls one thing from another mod: `$.prismantis.markdown`, declared in [types/index.d.ts](types/index.d.ts).

## Limits

- Only the terminal is drawn, not the desktop app or VS Code.
- A block takes its colors once it is complete. Text still streaming has Claude Code's own look.
- In the fullscreen layout, text that names a file keeps Claude Code's look, so the path stays clickable.
- Code over 400 lines, or in a language that isn't bundled, keeps Claude Code's look. So does any markdown neither mod can read with certainty.
- Claude Code also keeps drawing calls it folds into one line (reads, searches), errors, output that has colors of its own, and the call rows of the `ctrl+o` view.
- The first C++ block of a session takes about 2 s to color, and resuming a session that has one about 5 s. Other languages take at most 0.25 s the first time.
- In a resumed session your earlier prompts are white, because Claude Code no longer says who wrote them.

## Security

The mod only draws. It makes no network calls, runs no programs and writes no files. It reads the session's folder, `HOME` and Claude Code's settings, and writes the clipboard when you press a copy button. The stored conversation and token use don't change. `claude plugin validate .` lists every call it makes.

prismantis is separate code with its own access; read [its repository](https://github.com/NahumLitvin/prismantis) before installing.

## Troubleshooting

There is nothing to run or monitor. If replies lose their colors:

1. Run `claude plugin list`. If prismantis is missing or disabled, run `claude plugin install prismantis@dracula-stream` or `claude plugin enable prismantis@dracula-stream`.
2. Run `claude plugin validate <folder>` on the installed copy. An error there means this Claude Code version changed something the mod uses.
3. Run `claude --debug` and look for `dracula-stream` in the log. A skipped hook is named there with the reason. `starting onig.wasm` there means only C++ lost its colors.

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

To move prismantis to a new release, change `version`, the URL and `sha256` together in [marketplace.json](.claude-plugin/marketplace.json).

| Path | What it holds |
| --- | --- |
| `hooks/register.tsx` | The hooks: which parts of the stream the mod draws |
| `hooks/draw.tsx` | The drawing of replies, code, commands and diffs |
| `hooks/markdown.ts` | Splitting a reply into blocks and finding paths and numbers |
| `hooks/embedded.ts` | Finding scripts inside shell commands |
| `hooks/engine.ts` | Loading languages and caching colored code |
| `hooks/calls.ts`, `hooks/diff.ts` | Reading tool calls and edits |
| `hooks/palette.ts` | The colors |
| `highlighter/` | The build and check of the bundled highlighter |

## License

MIT. Bundled grammars and Shiki keep their own licences.
