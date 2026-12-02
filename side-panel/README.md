# side-panel

A Claude Code mod that docks a narrow panel beside the chat. It gathers three things you would otherwise have to ask for: how full the context window is, how much of your usage limits you have spent, and which files the session has touched.

The panel's labels are in Spanish (Contexto, Límite de uso, Archivos).

## What it shows

The panel is split into three sections, top to bottom.

### Context

- The model in use and its effort level, aligned to the right of the title. Model identifiers are shown as readable names, for any model.
- A bar split by color according to what fills the context window.
- Tokens used over the window size, and the percentage.
- One row per category (messages, tools, system prompt, skills, memory files, agents…) sorted by usage, with the autocompact buffer and the free space last. Hover a row to see the category's full name.

### Usage limit

- The 5-hour limit and the weekly limit, each with the percentage used, the time it resets and a thin bar.
- The bar changes color as the limit fills up.
- Available when your account reports limits (Claude subscriptions). Without them, the section stays empty.

### Files

- A tree of the files the session created, edited or deleted, with the lines added (`+N`) and removed (`-N`) next to each one.
- Folders collapse to keep the tree short; hover a name to see the full file or folder name (without repeating the line counts).
- A deleted file stays visible, faded, for 30 seconds before it disappears.
- The tree starts empty each time Claude Code starts, so it only reflects the current session.
- Common noise folders (version control, dependencies, caches, build output) are ignored.

## Install

Add the repository as a marketplace and install the plugin (see the repository root for the other mod):

```
claude plugin marketplace add qubitpengu/pengu-mods
claude plugin install side-panel@qubitpengu-mods
```

Restart Claude Code, or run `/reload-plugins`, after installing.

## Use

The mod loads in every session but stays closed. Open it with:

```
/side-panel
```

It takes 37 columns on the right side of the terminal and keeps a transparent background, so it blends with your terminal theme. The panel updates by itself every few seconds and after each tool call.

Plugin panes have their own keys: `ctrl+x` followed by an arrow key resizes the pane, and `ctrl+x` followed by `x` closes it. You can change them in `~/.claude/keybindings.json`.

## Requirements

- A Claude Code version that supports mods (plugins with a hooks module).
- A terminal wide enough to hold the chat plus 37 columns.
- A Nerd Font in the terminal, for the file icons. Without one, icons show as empty boxes; everything else works.

## Compatibility and conflicts

- **Other panes or side bars.** Claude Code gives each pane its own space. If another plugin also opens a pane, open one at a time or resize them with the pane keys.
- **Narrow terminals.** If the chat becomes too cramped, close the panel with `ctrl+x x`, or widen the window.
- **Missing icons.** Install a Nerd Font and select it in your terminal.
- **Empty usage section.** The limits come from the account; sessions that use an API key or a provider without limits have nothing to show.
- **Empty file tree.** Only files changed during the current session appear. Files changed outside Claude Code are picked up too, as long as they sit in the session's project folder.
- **Large projects.** The tree rescans the project folder every few seconds; the ignored folders keep that cheap. If it is still slow, keep the session's root folder small.
- **Terminal shortcuts.** The panel defines no shortcuts of its own, so it does not collide with the terminal or shell ones.

## Files

- `hooks/register.tsx`: the whole mod (data collection and drawing).
- `types/index.d.ts`: types of the data it keeps.
- `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`: plugin and marketplace manifests.

## License

MIT, by QubitPengu. See `LICENSE`.

