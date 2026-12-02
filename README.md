# QubitPengu mods for Claude Code

A small collection of mods for Claude Code, installable from a single marketplace.

| Mod | What it does |
| --- | --- |
| [`side-panel`](side-panel) | A docked panel beside the chat with the context window usage, your 5-hour and weekly usage limits, and a live tree of the files the session touched, with added and removed lines. |
| [`image-preview`](image-preview) | Hover a pasted `[Image #N]` in the prompt and the picture opens in a card above it. Sharp in terminals that draw images, with a block-character fallback elsewhere. |

Each folder has its own README with the full list of features, requirements and solutions to common conflicts.

## Install

Add the marketplace once:

```
claude plugin marketplace add qubitpengu/pengu-mods
```

Then install the mods you want:

```
claude plugin install side-panel@qubitpengu-mods
claude plugin install image-preview@qubitpengu-mods
```

Restart Claude Code, or run `/reload-plugins`, after installing. Update later with `claude plugin marketplace update qubitpengu-mods`.

## Licenses

Each mod carries its own `LICENSE` in its folder; all of them are MIT.

- `side-panel`: by QubitPengu.
- `image-preview`: by QubitPengu, derived from [image-preview by midudev](https://github.com/midudev/better-claude), whose copyright notice is kept in its license file.
