# TellBreak changelog

Version increments track accepted update iterations after the initial `V1.0` baseline. They do not count every individual source edit or exploratory attempt.

## V1.1 — Iteration 1

- Fixed recursive saved-session clearing by moving the logic into `frontend/src/api/sessionStore.js` and removing the localStorage key safely.
- Added regression tests for session save/read/clear, malformed stored JSON, and unavailable storage.
- Updated the app's visible header and footer version labels to `V1.1`.
