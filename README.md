# Ava — English Speaking Coach (mobile web app)

A free, install-from-browser English speaking coach for learners whose first language is Urdu.
Hands-free voice conversation, verified corrections, practice cards with spaced re-tests, quick-fire and
Urdu→English drills, progress tracking. Works on Android (Chrome) and iPhone (Safari).

- AI: Groq free tier (speech recognition `whisper-large-v3-turbo`, chat `llama-3.3-70b-versatile`), called from the
  browser with the learner's own key. No server.
- Voice output: the phone's built-in voices.
- Data: stored only in the browser (localStorage).
- Corrections are proposed by the AI and verified by code (the quoted words must exist in what was said and
  differ from the fix).

Setup for learners: see `docs/INSTALL_GUIDE.md`. Developers: `node --test tests/core.test.mjs`; open with `?mock=1` to
try the UI without a key.

## Privacy

See [PRIVACY.md](PRIVACY.md) for the privacy policy and terms of use.
