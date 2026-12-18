# Changelog

## Unreleased

- **The same words, saved more than once.** A word you saved several times, each time with a different other half, shows how many in the selection bubble and on its entries in History. Click the number to see them all together; the capsule at the top of History (or Esc) goes back to everything.

## 1.0.5

- **Words you saved before are marked.** In the quick panel, a word or phrase you once saved to History with the bookmark gets a pale yellow background, lighter than a highlighted match, wherever it shows up again, in the input or the result. Select it, and the bubble shows on its left what it was paired with in History. Click that to open History at the entry.
- The bookmark on saved entries in History is yellow, like the bookmark in the bubble.
- Searching History marks what it found in each entry.
- The release build is marked with the SDK it was made with again, so macOS 27 always shows its own look (Liquid Glass toolbars, rounder controls). The icon field in Settings → Actions is wider to fit it.
- **Settings → Shortcuts.** Change the shortcut that opens the quick panel (⇧⌥Space) if another app uses it. Risee warns when macOS or another app already has the one you pick. The page also lists the keys that work inside the quick panel: ⌥ + arrows, Return and Esc.

## 1.0.4

- **A welcome for new users.** Risee asks what you will use it for and which languages you need, and says where your data is. Then a short tour with sample text goes through translating, highlighting matching words, saving them and finding them in History. It needs no key and sends nothing. The last page helps with the two things to set up: Accessibility and an API key. See it again from Settings → General.
- Without an API key, the menu has Finish Setting Up, and Settings no longer opens by itself at every start.

## 1.0.3

- **Select a word or phrase in the quick panel** and a small bubble appears. It highlights the matching part in the other box, reads the selection aloud and adds it to History. It stays open, so you can do all three in a row. Select the same words again, or the part that matched them, and they are still highlighted and saved. The highlight works for every action, not only translations, and needs an API key.
- Entries saved from a selection have a bookmark in History and in the eye panel, and History can show only those.
- History entries can be edited: click the pencil. A selection saved without a highlight leaves the other half empty, for you to fill in later.
- The menu no longer has Check Automatically. The setting is in Settings.

## 1.0.2

- The language capsules no longer disappear when you page through the actions after choosing one.

## 1.0.1

- Risee has its own icon back: the two hand-drawn eyes.

## 1.0.0

The first native version of Risee, rewritten in Swift for macOS 14 or later.

- **Quick panel** (⇧⌥Space): opens at the cursor with the text you selected. Translate, summarize, polish, explain, reply or write an email, or use prompts of your own.
- **Eye panel**: your recent results in a small floating panel, with your own language blurred until you want to see it.
- **History**: every result, with read aloud, copy and language correction.
- **Your own key**: OpenRouter, OpenAI, Anthropic, Gemini, DeepSeek or any OpenAI-compatible service. Keys stay in the Keychain, everything else on your Mac.
- **Read aloud**: macOS voices, OpenRouter or Google Cloud.
- Risee updates itself: it looks for a new version once a day and installs it when you say so.
