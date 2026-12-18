<p align="center"><img src="docs/images/icon.png" width="128" alt=""></p>
<h1 align="center">Risee</h1>
<p align="center"><b>Read and write in any language, right where you are.</b><br>A Mac menu bar app: select text anywhere, press <kbd>⇧</kbd><kbd>⌥</kbd><kbd>Space</kbd>, and translate, polish or answer it.</p>
<p align="center">
  <a href="https://risee.gochris.work/"><b>Website</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/c-hri-sw-u/Risee/releases/latest"><b>Download for Mac</b></a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md"><b>What’s new</b></a>
</p>

![The quick panel: an English sentence in the input box, its Chinese translation below, and the actions and languages on two curved rows of capsules around them](docs/images/quick-panel.png)

## What you can do

- **Translate** the selected text, or **summarize**, **polish** and **explain** it.
- **Write** a reply or an email from a few words.
- **Make your own actions**, each with its own prompt.
- **Learn as you go.** The eye panel keeps your recent results on screen, with your own language blurred, so you read the other one first.
- **Listen.** Any result can be read aloud, by a macOS voice, OpenRouter or Google Cloud.
- **See what matches.** Select a word in the quick panel to highlight the part of the other text it belongs to, hear it, or save the pair.
- **Look back.** History keeps every result, and you can copy and edit it.

## Your key, your Mac

Risee has no account and no server. You bring an API key for OpenRouter, OpenAI, Anthropic, Gemini, DeepSeek or any OpenAI-compatible service, and your text goes straight to that service. The key is kept in the Keychain, and your history and settings stay on your Mac.

## Install

[Download the DMG](https://github.com/c-hri-sw-u/Risee/releases/latest), open it and drag Risee into Applications. Or with [Homebrew](https://brew.sh):

```bash
brew install --cask c-hri-sw-u/risee/risee
```

It needs macOS 14 or later and a Mac with Apple silicon. Releases are signed and notarized, and Risee updates itself when you say so.

## Start

1. Open Risee. A short tour shows how it works, and then helps you add your API key. You can also add it in **Settings → API Keys**.
2. Allow **Accessibility** when asked: Risee needs it to copy the text you have selected in other apps.
3. Select some text, press <kbd>⇧</kbd><kbd>⌥</kbd><kbd>Space</kbd>, pick an action and press <kbd>Return</kbd>.

In the quick panel, <kbd>⌥</kbd> with the arrow keys moves between actions and languages, and <kbd>Esc</kbd> goes back or closes it.

## Build it yourself

```bash
./scripts/build-app.sh --open
```

Needs Xcode 15.2 or later. Signing and release steps are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). The original Electron app is on the [`electron`](../../tree/electron) branch.

## License

Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md): use, change and share it for any noncommercial purpose. Commercial use needs separate permission from the author. Copyright © 2026 Chris Wu. Updates by [Sparkle](https://sparkle-project.org) (MIT).
