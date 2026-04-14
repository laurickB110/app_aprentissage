# Learning Notes

This MVP implements a narrow set of high-leverage learning-science ideas rather than a broad feature list.

## Principles implemented

### 1. Retrieval practice / active recall

- The study flow always shows the front first, forces a reveal step, and only then allows grading.
- Cards are rewritten toward cues and questions instead of passive prompts where the import heuristics can do so reliably.
- `Again / Hard / Good / Easy` is recorded per review, which creates immediate feedback and prevents the “I read it so I know it” trap.

Sources:

- Roediger, H. L., & Karpicke, J. D. (2006). _Test-enhanced learning: Taking memory tests improves long-term retention_. Science. https://doi.org/10.1126/science.1127331
- Dunlosky, J. et al. (2013). _Improving Students’ Learning With Effective Learning Techniques_. Psychological Science in the Public Interest. https://doi.org/10.1177/1529100612453266

### 2. Spaced repetition

- Review cards persist interval, due date, ease factor, lapses, and learning step.
- New cards use short learning steps before graduation to long-term review.
- Lapses move cards into relearning instead of pretending the old interval still applies.

Sources:

- Anki FAQ: _What spaced repetition algorithm does Anki use?_ https://faqs.ankiweb.net/what-spaced-repetition-algorithm
- Cepeda, N. J. et al. (2006). _Distributed practice in verbal recall tasks: A review and quantitative synthesis_. Psychological Bulletin. https://doi.org/10.1037/0033-2909.132.3.354

### 3. Interleaving

- The Today queue mixes due review cards across decks by due time instead of forcing single-topic batching.
- The UI encourages short mixed sessions rather than one large cram block.
- This is not full algorithmic interleaving by content type yet; it is a queue-level implementation in the MVP.

Source:

- Dunlosky, J. et al. (2013). https://doi.org/10.1177/1529100612453266

### 4. Desirable difficulties

- Learning steps are short enough to require effortful recall again soon after a miss.
- `Hard` exists as a real option instead of a binary pass/fail model, which keeps recall effort high without collapsing the interval entirely.
- The app avoids heavy gamification so the focus stays on honest effort and calibration.

Source:

- Bjork, R. A., & Bjork, E. L. (2011). _Making things hard on yourself, but in a good way: Creating desirable difficulties to enhance learning_. In Gernsbacher et al. https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/07/BjorkBjork2011.pdf

### 5. Cognitive load management

- Import heuristics penalize long prompts and long answers.
- Card preview shows warnings for prompts that are too broad, too passive, or likely to bundle multiple facts.
- The default new-card limit is conservative so review debt does not turn into overload.

Source:

- Sweller, J. (1988). _Cognitive load during problem solving: Effects on learning_. Cognitive Science. https://doi.org/10.1207/s15516709cog1202_4

### 6. Good flashcard writing

- The app pushes toward atomic cards, short answers, and one hidden idea at a time.
- `Misconception` cards are included because misconceptions are easier to fix when the error is named explicitly and corrected immediately.
- `Drill` cards are included for short procedures and worked steps when pure fact recall is not enough.
- Cloze cards are allowed, but the UI warns when the hidden material is too broad.

Source:

- Piotr Wozniak, _20 rules of formulating knowledge_. SuperMemo. https://www.supermemo.com/en/blog/twenty-rules-of-formulating-knowledge

### 7. Gamification without corrupting the learning signal

- The app gives immediate feedback through optional haptics, sound, small motion, XP, streaks, and cosmetic-only unlocks.
- Rewards are cosmetic only. They do not shorten intervals, change grades, or encourage spammy “easy” taps.
- `Good` yields more XP than `Easy` so the game layer does not bias users toward chasing effortless cards.
- There is no default time pressure, no countdown, and no punishment screen for misses.
- `Focus mode` removes the extra feedback layer while leaving active recall, spacing, and notifications unchanged.

Sources:

- Deci, E. L., Koestner, R., & Ryan, R. M. (1999). _A meta-analytic review of experiments examining the effects of extrinsic rewards on intrinsic motivation_. Psychological Bulletin. https://doi.org/10.1037/0033-2909.125.6.627
- Bjork, R. A., & Bjork, E. L. (2011). https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/07/BjorkBjork2011.pdf

## How the app translates research into UX

- `Again` moves a card into immediate relearning. That supports corrective retrieval instead of passive rereading.
- Long cards are marked as weak before save. That is a direct defense against cognitive overload and the minimum-information failure mode.
- The Today screen exposes a bounded new-card count, because unlimited novelty is a common cause of review collapse.
- Notifications are optional and capped. The app only schedules the next reminder on a date that actually has due review work.
- Universal paste import accepts raw notes, RELAY_SRS_V1 blocks, and a line-based fallback so good card-writing practices can start outside the phone and still survive copy/paste.
- The optional game layer is paced and cosmetic, which keeps the retrieval and scheduling signal honest.

## What is intentionally not over-claimed

- The importer is heuristic. It cannot always infer the best card automatically from messy notes.
- Interleaving is present at the session level, but the app does not yet infer conceptual similarity or automatically rotate categories within a deck.
- Retention estimate is a simple review-log ratio, not a psychometric model.
