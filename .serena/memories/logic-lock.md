# Logic lock

Documented behavior stays as written until the user explicitly orders that behavior changed.

An order is a user sentence that names the behavior to change. A visual request, a why/how question, a refactor, a test request, a background wakeup, and an automatic follow-up are not orders.

Before editing behavior, read the matching invariant. Visit-note display rules: workspace memory file `../../.serena/memories/invariants/visit-notes.md`. Wage UI notes: `mem:compensation/wages`.

Allowed without an order: presentation that leaves documented behavior intact, and a fix that restores documented behavior.

Do not rewrite an invariant to match an unsanctioned change. If code and an invariant disagree, keep the invariant and report the mismatch.
