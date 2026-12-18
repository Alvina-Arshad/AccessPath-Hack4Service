# AccessPath: 2-minute demo video script

**Setup before recording**
- Open https://alvina-arshad.github.io/AccessPath-Hack4Service/ in a fresh browser window at 1440 × 900 or larger, with zoom at 100%.
- If you have used the app before, go to Settings → Reset demonstration.
- Hide bookmarks and extensions, and turn on screen-recorder cursor highlighting.
- Speak slowly. Each block below is about 12–18 seconds. Stage directions are in *[brackets]*.

---

### 0:00–0:12 · The problem
*[Overview page, still. Slowly point at the red banner.]*

> "A building can be labelled 'accessible', and someone can still fail to finish their exam there. A staircase at the entrance, an announcement that is only spoken, a forty-five-minute standing queue. One barrier is enough. AccessPath asks a different question: can *you* actually complete this activity?"

### 0:12–0:30 · Real instructions in, evidence out
*[Click **Analyze Instructions** → **Examination notice** → **Analyze text**. Click one finding's "Sentence 5" link so the source sentence highlights.]*

> "I start with what people actually receive: an exam notice. AccessPath reads it right here in the browser, using transparent rules, not a black-box AI. Every finding is linked to the sentence it came from: '9 steps', 'loudspeaker', 'queue'. I can correct or reject anything. And what the letter *doesn't* say stays unknown and becomes a question to ask. Silence never counts as accessible."

### 0:30–0:42 · Requirements, not diagnoses
*[Click **Accessibility Profile**. Hover the Essential / Preferred controls on Step-free access.]*

> "Requirements are preferences, not medical labels. Step-free access, avoiding long standing and written announcements are *essential* for this person. Quiet spaces and plain language are *preferred*."

### 0:42–1:00 · Critical failure points
*[Click **Barrier Analysis**. Point at the stage chain, then the red sentences under it.]*

> "Here's the key idea. Stages depend on each other. Stairs at stage 2 don't just fail stage 2. They make every later stage unreachable. These are critical failure points. The average score might look fine, but AccessPath will never let a good average hide a single essential blocker."

### 1:00–1:30 · The signature feature: minimum accommodations
*[Click **What-if Simulator**. Scroll to **Optimizers → Minimum accommodations**. Point at the summary row, then one "Needed — without it…" line, then switch strategy to **Lowest modeled cost**, then open **Optimization details**.]*

> "So what's the *smallest* change that fixes it? The optimizer searches every valid combination of accommodations. It respects prerequisites, never picks one that isn't offered, and never quietly drops an essential need. Five interventions take the unmet essential conflicts from four to zero, and it explains why each one is needed. Two items have unknown availability, so the result is labelled *conditional*, with the exact questions to ask the provider. I can switch strategy to lowest cost or least time, and see the search statistics behind the answer."

### 1:30–1:42 · Before and after
*[Click **Apply this combination**, scroll to the top: journey comparison and impact summary.]*

> "Applying it shows the original and simulated journey side by side, stage by stage. This is clearly marked as a *hypothetical* simulation. It doesn't mean the provider has agreed to anything."

### 1:42–1:52 · Access Passport
*[Click **Access Passport**. Tick the review checkbox, then point at **Print / Save PDF**.]*

> "Finally, everything becomes an Access Passport: a portable summary and an editable request letter. The user decides what to include and whether to share it. Nothing is sent automatically."

### 1:52–2:00 · Close
*[Back to **Overview**. Point at **Try Interactive Demo** and the sidebar's **Organization Insights**.]*

> "There's a guided demo for judges, and an organization view that ranks improvements across synthetic profiles. AccessPath turns 'is it accessible?' into 'can I take part, and what is the smallest change that makes that true?'"

---

**Honesty notes (don't overclaim on camera)**
- All institutions and scenarios are fictional demonstration data.
- Text analysis is deterministic pattern matching, not AI.
- Benchmark scores are on synthetic, author-written cases. There has been no real-world validation and no user study.
- Costs and times are modeled estimates.
