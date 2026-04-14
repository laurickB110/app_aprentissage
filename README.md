# Relay

Relay is an offline-first Android flashcard app that turns pasted notes or universal study exports into short study cards, schedules reviews with an Anki-style SM-2-inspired scheduler, and sends at most one local reminder per day when there is actual review work due.

## What ships in this MVP

- Local note import that generates `Q/A`, `cloze`, `misconception`, and `drill` cards
- Universal `RELAY_SRS_V1` import (`v1.0` + `v1.1`) plus line-based fallback import
- Card-quality preview with edit/delete before save
- Duplicate detection in preview and on insert
- Today queue with due cards plus a configurable new-card limit
- Study flow with optional typed-answer active-recall mode
- Multiple-choice (`MCQ`) cards with immediate correctness feedback
- Study grading with `Again / Hard / Good / Easy`
- Persistent scheduling state per card: interval, ease, due date, lapses, learning step
- Optional game layer: haptics, sound, XP, streaks, cosmetic unlocks, focus mode
- Decks, tags, search, stats, onboarding, settings, and help
- Deck export back to `RELAY_SRS_V1`
- Local Android notifications only
- SQLite storage with schema versioning and a default `Inbox` deck

## Stack

- Expo React Native 55 with Expo Router
- Local SQLite via `expo-sqlite`
- Local notifications via `expo-notifications`
- Optional feedback via `expo-haptics`, `expo-audio`, and `expo-clipboard`
- TypeScript, ESLint, Prettier
- Scheduler and RELAY parser unit tests via Vitest

## Prerequisites

- Node.js 20+
- npm 10+
- Java 21 recommended
- Android Studio with Android SDK platform 36, build-tools 36.0.0, and NDK 27.1.12297006

If your SDK lives in the default location, these env vars are usually enough on Linux/macOS:

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export ANDROID_SDK_ROOT="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
```

## Install dependencies

```bash
npm install
```

## Run on an Android emulator

1. Start an emulator from Android Studio.
2. Build and install the development build:

```bash
npm run prebuild
npm run android
```

3. On later runs, if native code has not changed, start Metro only:

```bash
npm run start
```

## Run on a physical Android phone

1. Enable Developer Options and USB debugging on the phone.
2. Connect it over USB.
3. Confirm the device is visible:

```bash
adb devices
```

4. Build and install the dev build on the device:

```bash
npm run prebuild
npm run android:device
```

5. If the app is already installed and you only need Metro:

```bash
npm run start
```

## Build installable Android artifacts

Debug APK:

```bash
npm run build:android:debug
```

Expected output:

`android/app/build/outputs/apk/debug/app-debug.apk`

Release APK:

```bash
npm run build:android:release
```

Expected output:

`android/app/build/outputs/apk/release/app-release.apk`

Note: the generated release build currently uses the debug signing config. That is fine for local device testing, but not for Play Store distribution.

## Checks

```bash
npm run lint
npm run test
npx tsc --noEmit
npm run format:check
```

## Project structure

- `app/`: Expo Router routes and screen-level UI
- `src/db/`: migrations, repository, and domain types
- `src/features/import/`: rule-based note-to-card generation
- `src/features/relay/`: RELAY parser, serializer, and fallback-format support
- `src/features/game/`: optional progression and cosmetics layer
- `src/features/scheduler/`: review scheduler and tests
- `src/providers/`: app bootstrapping and notification sync
- `assets/sounds/`: local feedback sounds
- `docs/learning-notes.md`: learning-science rationale with citations
- `docs/tech-notes.md`: architecture, scheduler parameters, build notes
- `PRIVACY_POLICY.md`: minimal offline-first privacy policy

## Universal exchange format

Relay supports a copy-paste-safe format called `RELAY_SRS_V1`.
Current export version is `1.1` (the importer stays backward-compatible with `1.0`).

Example:

```text
---RELAY_SRS_V1_START---
{
  "version": "1.1",
  "deck": "Biology",
  "language": "fr",
  "tags": ["cells"],
  "cards": [
    { "type": "qa", "front": "What is ATP?", "back": "The cell's main energy currency." },
    { "type": "cloze", "cloze": "Mitochondria produce {{c1::ATP}}.", "back": "ATP" },
    {
      "type": "mcq",
      "question": "Which symptom often indicates overfitting?",
      "options": [
        "low training accuracy",
        "validation loss increases",
        "dataset is too large",
        "model is too simple"
      ],
      "correct": 1,
      "explanation": "Validation degrades while training stays strong."
    }
  ]
}
---RELAY_SRS_V1_END---
```

Fallback lines also work:

```text
QA | What is ATP? | The cell's main energy currency.
CLOZE | Mitochondria produce {{c1::ATP}}. | ATP
MIS | Common mistake: confusing diffusion with osmosis. | Osmosis is diffusion of water across a semipermeable membrane.
DRILL | Solve for x: 2x + 4 = 12 | Subtract 4, then divide by 2. x = 4.
MCQ | Which symptom indicates overfitting? | low train acc | val loss increases | huge dataset | simple model | correct=2 | explanation=Validation worsens while training remains high.
```

Notes:
- In JSON `mcq`, `correct` is a 0-based index.
- In fallback `MCQ | ... | correct=2`, `correct` is interpreted as 1-based.

## Known limitations

- Import is heuristic and local-only; it works best on short factual notes and clean bullet points.
- Search uses simple SQLite `LIKE` matching, not full-text search.
- Release signing is still the default debug keystore.
- Android share-sheet import is not implemented yet; copy/paste is the universal path.
- There is no sync, backup, or multi-device support in the MVP.

## Next iterations

1. Add Android share-intent import for selected text from other apps.
2. Add a proper editor for deck metadata and tag filters.
3. Add optional secure LLM import assistance behind an explicit API-key setting.
4. Replace the debug release signing config with a real keystore flow for distribution.
