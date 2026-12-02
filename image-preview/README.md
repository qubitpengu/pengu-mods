# image-preview

A Claude Code mod: paste an image into the prompt and, when you hover its `[Image #N]` tag, the picture appears in a small card above the prompt. You can check what you are about to send without leaving the keyboard flow.

It is based on the original [image-preview by midudev](https://github.com/midudev/better-claude), reduced to what is needed to see the images, with the changes listed below.

## What it does

- **Hover to preview.** Move the pointer over `[Image #N]` in the prompt and the picture opens above it. Leave the tag and the card closes.
- **Also in sent messages.** The same tags in prompts you already sent open the picture too, and a row above the prompt lists the images of the draft.
- **Click to open.** A click on the tag opens the image in the system's viewer.
- **Sharp pictures.** In terminals that can draw images (Ghostty, kitty), the card shows the real picture, not a rough approximation. Elsewhere it is drawn in colored block characters.
- **No clutter.** The tag keeps its plain `[Image #N]` look: no icons or extra marks.
- **No overlap.** The card always sits in the band above the prompt, so it never floats over chat text and nothing is drawn across the picture. It has no border and no caption.
- **Optional window.** Where the terminal cannot draw pictures, the card can open in a small window of its own by the pointer. It is off by default; turn it on with **Preview in a window** in the plugin options.
- **Survives `/resume`.** Switching sessions with `/resume` inside a running session keeps the preview working.

## Install

Add the repository as a marketplace and install the plugin (see the repository root for the other mod):

```
claude plugin marketplace add qubitpengu/pengu-mods
claude plugin install image-preview@qubitpengu-mods
```

Restart Claude Code, or run `/reload-plugins`, after installing.

## Requirements

- A Claude Code version that supports mods (plugins with a hooks module).
- Fullscreen mode: Claude Code only reports the pointer there, so without it nothing can be hovered.
- ImageMagick (`magick` or `convert`) on Linux, to shrink the pictures. macOS uses `sips`, which comes with the system.
- A terminal with the kitty graphics protocol for sharp pictures. Others get the block-character version.

## Compatibility and conflicts

- **Pixelated picture in Ghostty.** Claude Code only enables terminal images when the terminal says it supports them. If your Ghostty configuration changes the terminal type, Claude Code does not enable them. Set `CLAUDE_CODE_FORCE_TERMINAL_IMAGES` to `1` under `env` in `~/.claude/settings.json`, or restore the terminal type Ghostty sets by default. Restart Claude Code afterwards.
- **No preview at all.** Check that you are in fullscreen mode and that the plugin is enabled in `/plugin`.
- **Terminals without graphics (Warp, iTerm2, Terminal.app, VS Code).** The card is drawn in block characters. Turn on **Preview in a window** for a sharp picture on macOS, Windows, or Linux with X11 and Python's Tk.
- **Sandboxed terminals.** A terminal that cannot read the picture's file (for example a Flatpak build) is sent the picture's bytes instead; the mod detects this by itself.
- **Remote sessions (SSH).** The window option is ignored there, because the window would open on the other machine; the terminal draws the card.
- **Tall prompts.** The card is limited to half of the terminal's rows. On a very short terminal it shrinks.
- **Old background sessions.** A session that was sent to the background keeps the settings it started with. If a resumed session behaves differently from a new one, stop the background session (`claude stop <id>`) and start it again.

## Changes from the original

- The card always opens in the band above the prompt, never over the chat; no border and no caption.
- It sets itself up again after `/resume`, when Claude Code stops sending prompt events.
- The window option is off by default.
- Update checks and extra settings were removed.

## Files

- `hooks/register.tsx`: the mod (state, placement of the card, events).
- `hooks/chip.tsx`: the pointer targets on the tags.
- `hooks/pixels.ts`: the block-character drawing.
- `hooks/window.ts`: the window programs.
- `types/index.d.ts`: Claude Code's mod types.

## Credits and license

Made by QubitPengu, MIT license (see `LICENSE`).

This mod is derived from [image-preview by midudev](https://github.com/midudev/better-claude), also MIT-licensed. His copyright notice stays in `LICENSE`, as the license requires for derived work.
