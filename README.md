# Risee

A macOS menu bar app for reading and writing in other languages. Select text anywhere, press ⇧⌥Space, and translate, summarize, polish or explain it without leaving what you're doing.

Risee is a native Swift/SwiftUI app for macOS 14 or later. You bring your own API key, and everything is stored on your Mac.

## Features

- **Quick panel** (⇧⌥Space): opens at the cursor with the selected text. Pick an action and a target language from the capsules around the input.
- **Eye panel**: a small floating panel with your recent results. Native-language text is blurred, so you read the other language first.
- **History**: every result, with read aloud, copy and language correction.
- **Actions**: Translate, Summarize, Polish, Explain, Reply and Email, or write your own prompts.
- **Models**: OpenRouter, OpenAI, Anthropic, Gemini, DeepSeek or any OpenAI-compatible endpoint. Keys are kept in the Keychain.
- **Read aloud**: macOS voices, or OpenRouter and Google Cloud text-to-speech.

## Build

```bash
./scripts/build-app.sh --open
```

The script builds `build/Risee.app`. It signs the app with a Developer ID certificate if your keychain has one, and signs it ad hoc otherwise.

Risee needs Accessibility permission to copy the text you have selected in other apps.

## Electron version

The original Electron app is on the [`electron`](../../tree/electron) branch.

## License

Risee is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may use, modify and share it for any noncommercial purpose. Commercial use requires separate permission from the author.
