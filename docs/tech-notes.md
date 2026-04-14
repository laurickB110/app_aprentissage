# Tech Notes

## Stack choice

I chose Expo React Native because the user requirement prioritized “works on device fast” over deep architecture. Expo 55 gives a quick Android dev-build path, but still allows a local `android/` project and Gradle APK output after prebuild.

Key references:

- Expo dev builds: https://docs.expo.dev/develop/development-builds/create-a-build/
- Expo config schema for Android blocked permissions is used locally via `@expo/config-types` during prebuild.
- Expo SQLite: https://docs.expo.dev/versions/latest/sdk/sqlite/
- Expo Notifications: https://docs.expo.dev/versions/latest/sdk/notifications/
- Expo Audio: https://docs.expo.dev/versions/latest/sdk/audio/
- Expo Haptics: https://docs.expo.dev/versions/latest/sdk/haptics/
- Expo Clipboard: https://docs.expo.dev/versions/latest/sdk/clipboard/
- Google Play Data safety: https://support.google.com/googleplay/answer/11416267
- Google Play App content / policy expectations: https://support.google.com/googleplay/android-developer/answer/16852659

## Architecture overview

### Routing

- Expo Router drives the app shell.
- Tabs: `Today`, `Decks`, `Import`, `Stats`, `Settings`
- Stack screens on top: `Onboarding`, `Study`, `Deck detail`, `Card editor`, `Help`

### Local persistence

- Storage is SQLite through `expo-sqlite`.
- Migrations are explicit and versioned with `PRAGMA user_version`.
- Foreign keys are enabled on connection initialization so deck deletion also cleans up cards and review logs.
- The database is initialized in `app/_layout.tsx` before the UI renders.

### Data model

`decks`

- `id`
- `name`
- `description`
- `color`
- `created_at`
- `updated_at`

`cards`

- `id`
- `deck_id`
- `type` (`qa`, `cloze`, `misconception`, `drill`)
- `front`
- `back`
- `template` (used for cloze markup)
- `tags_json`
- `source_excerpt`
- `source_meta_json` (import format, language, optional source info)
- `difficulty`
- `quality_score`
- `warnings_json`
- `fingerprint`
- `status` (`new`, `learning`, `review`, `relearning`)
- `due_at`
- `interval_days`
- `ease_factor`
- `reps`
- `lapses`
- `learning_step`
- `last_reviewed_at`
- `created_at`
- `updated_at`
- `is_archived`

`review_logs`

- one row per grade event
- stores previous and next state summary for lightweight analytics

`settings`

- key/value table for app configuration, reminder state, and optional progression data
- includes:
  - reminder settings
  - onboarding state
  - game toggles
  - XP / total reviews / streaks
  - unlocked cosmetics and equipped theme, sleeve, avatar
  - last reward metadata

## Scheduler choice

I implemented a simplified Anki-style SM-2 family scheduler instead of cloning Anki exactly. The goal was transparent behavior with the user-facing grades the request required.

### Parameters used

- Starting ease: `2.5`
- Minimum ease: `1.3`
- Learning steps: `1m`, `10m`
- Relearning steps: `10m`
- Graduating interval: `1 day`
- Easy interval from new: `4 days`
- Hard factor: `1.2`
- Easy bonus: `1.3`
- Lapse interval multiplier: `0.5`

### Review behavior

- `Again`
  - review cards become `relearning`
  - ease drops by `0.2`
  - lapses increment
  - next due is a short relearning step
- `Hard`
  - ease drops by `0.15`
  - interval grows conservatively
- `Good`
  - interval grows by current ease
- `Easy`
  - ease rises by `0.15`
  - interval grows by ease plus the easy bonus

### Why not copy modern Anki exactly?

- Anki’s current scheduler has more nuance than classic SM-2, including fuzz and more detailed state transitions.
- The MVP needed something explainable, testable, and small enough to maintain in a single repo.
- The chosen model preserves the public-facing behavior users expect from `Again / Hard / Good / Easy` without pretending to be byte-for-byte identical to Anki.

## Import pipeline

The import layer has three local-first entry points.

### Supported formats

- Raw notes:
  - heuristic rule-based generation on-device
- `RELAY_SRS_V1`:
  - copy-paste-safe format wrapped in start/end markers
  - JSON payload with versioning and schema checks
  - supports deck metadata, tags, language, source metadata, and four card types
- Fallback line format:
  - `QA | Question | Answer`
  - `CLOZE | Sentence with {{c1::blank}} | answer`
  - `MIS | misconception | correction`
  - `DRILL | prompt | expected answer`

### What it does

- Splits pasted text into note-sized units
- Detects simple `term: definition` structures
- Converts definitional statements into questions
- Builds cloze cards when one precise blank is plausible
- Builds misconception cards from patterns like “don’t confuse”
- Builds drill cards for short procedural prompts
- Scores card quality and emits warnings
- Validates RELAY blocks and fallback lines before preview
- Detects duplicates before save by comparing stable fingerprints against the local card table
- Exports any deck back to `RELAY_SRS_V1` for backup or sharing

### Why local-only in the MVP

- It satisfies the offline-first constraint.
- It avoids API keys, remote transmission, and policy overhead.
- It is predictable enough for a first install-and-test cycle.

### RELAY_SRS_V1 shape

```json
{
  "version": "1.0",
  "deck": "Short deck name",
  "language": "fr",
  "source": { "type": "chat", "note": "optional", "title": "optional" },
  "tags": ["shared-tag"],
  "cards": [
    {
      "type": "qa|cloze|misconception|drill",
      "front": "Question or prompt",
      "back": "Expected answer",
      "cloze": "Text with {{c1::hidden}}",
      "difficulty": 1,
      "tags": ["card-tag"]
    }
  ]
}
```

Markers:

- `---RELAY_SRS_V1_START---`
- `---RELAY_SRS_V1_END---`

Validation decisions:

- version must be `1.0`
- cloze cards must contain `{{c1::...}}` markup
- unsupported lines or malformed JSON fail fast with a preview error

Parser tests cover:

- valid RELAY imports
- invalid version rejection
- fallback line parsing
- serialization back to RELAY

## Notifications

The reminder system is intentionally conservative.

- Notifications are off by default.
- Enabling reminders requests notification permission only when the user explicitly flips the switch.
- The app schedules one future local notification at a time.
- It first looks for the next calendar day that has review cards due.
- If there are no due review cards, it schedules nothing.

This design avoids the common anti-pattern of a repeating daily reminder that keeps firing even when the queue is empty.

## Permissions and privacy posture

- Requested app permissions are intentionally limited to:
  - `POST_NOTIFICATIONS`
  - `RECEIVE_BOOT_COMPLETED`
- `blockedPermissions` is used in Expo app config to remove sensitive or unnecessary permissions inherited from dependencies, including:
  - `RECORD_AUDIO`
  - `SYSTEM_ALERT_WINDOW`
  - `VIBRATE`
  - legacy external-storage permissions
- The final merged release manifest was rebuilt after these removals so the shipped APK does not request microphone access.

## Optional game layer

The game layer is implemented as an overlay on top of the same scheduler and review flow.

### What is stored

- total XP
- total reviews
- review streak and best streak
- unlocked cosmetics
- equipped theme, sleeve, avatar
- last reward day and reward payload

### Feedback loop

- `Again / Hard / Good / Easy` still drive the scheduler first.
- Review completion then updates XP and streaks.
- Sound, haptics, and confetti are gated behind settings and disabled by `Focus mode`.
- Rewards are cosmetic only and capped at one loot drop per completed review day.

### Why cosmetic-only rewards

- Cosmetic rewards are low-risk from a learning-quality perspective.
- They support delight and progression without changing intervals or nudging users toward dishonest grading.
- `Good` is intentionally worth more XP than `Easy` so the fastest way to farm XP is not to overuse easy wins.

## Edge cases handled

- Empty imports return a clear message instead of creating junk cards.
- Very large pastes are trimmed to keep generation responsive.
- Duplicate cards are highlighted in preview and skipped on insert using a stable fingerprint.
- Timezone changes are mitigated by resyncing reminders whenever the app returns to the foreground.
- Reset scheduling is per deck and does not destroy the card content itself.
- Deck export copies a `RELAY_SRS_V1` block to the clipboard before you remove or share a deck.
- Deleting a deck is confirmed and respects SQLite foreign-key cleanup.

## Tradeoffs

- Search is simple `LIKE` matching, not SQLite FTS.
- Deck tags are stored as JSON arrays for speed of implementation, not normalized relations.
- Release APK signing still uses the debug keystore generated by Expo prebuild.
- The importer favors precision over coverage, so some notes will require manual edits.
- The share-sheet import path is not in the MVP yet; copy/paste is the universal path.
- Cosmetic unlockables are intentionally small and hand-authored for the first release.

## Future improvements

1. Move tags into a normalized table and add deck/tag filters in Today.
2. Add Android share-intent import for selected text from other apps.
3. Add better retention metrics and per-deck recall breakdowns.
4. Add deck rename flow and richer deck metadata management.
5. Add proper signed release build config for Play readiness.
6. Add optional secure-storage-backed AI import assistance behind explicit user setup.
