# Pocket Radio

A minimal vintage pocket FM radio for iPhone, iPad, Android phones and tablets, and desktop browsers. Turn the damped rotary dial across 87.5–108.0 MHz through live WebAudio analog static to converge on a warm chord and reveal a short note hidden strictly inside the URL hash.

- Live app: https://peterkuo.github.io/pocket-radio/
- App directory: https://peterkuo.github.io/webApps/
- Source: https://github.com/peterkuo/pocket-radio

## How it works

1. **Tune the dial.** Rotate the brushed-metal knob, drag the frequency scale, scroll with a mouse wheel, tap `−` / `+` (hold to repeat), or use arrow keys (`Shift` for 1.0 MHz steps).
2. **Listen for the signal.** Real-time WebAudio synthesizes pink/white FM static, a faint band floor, a gentle heterodyne whistle near the target station, subtle mechanical detent clicks, and a warm analog chord as you lock in. No audio files are downloaded.
3. **Hide a note.** Tap **Hide a note** to pick a meaningful frequency (such as a date or anniversary), a short message, and an optional clue. The generated link packs them inside `#r=...` in the URL fragment.

## Privacy and limitations

- **Zero uploads.** Messages and clues live solely inside the URL fragment (`#r=...`), which browsers do not send to servers or analytics.
- **Not cryptographic encryption.** Anyone who receives the link can decode the fragment locally; it is a playful wrapper, not a vault for passwords or secrets.
- **Audio limits.** Mobile silent switches, locked screens, or backgrounding the app pause WebAudio automatically. Audio starts only after user interaction.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/pocket-radio/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments, hidden notes, user input, and tuning actions. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy. Use **? → Check for updates and install** in the installed app to upgrade it. If you are composing a note, reopen or close the composer before reloading. Both modes work offline from their last complete cache.

To keep a fixed version, download its offline HTML via **Ctrl+S**, **⌘S**, or **? → Download offline HTML**. The saved file never updates itself, even online. Download a new copy after updating the site.

For iPhone and iPad, use Safari’s **Share → Add to Home Screen**. For Android phones and tablets, open Chrome’s **⋮** menu and choose **Install** or **Add to Home screen**. Launch once online to cache the app.

Automatic follows the browser’s primary language or falls back to English if unsupported. All 18 languages are included. Only language and audio preferences (volume, click feedback, last demo frequency) are stored locally.

## Version history

Open Help (`?`) and expand **Version history** while online. Up to three recent older releases appear first; choose **Open** to view a fixed copy in a separate tab or **Download** to keep its standalone HTML. Each release isolates its own preferences.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the preview](http://127.0.0.1:4173/). Rebuild icons once with `node tools/icons.mjs` only if intentionally replacing the artwork. Regenerate the standalone offline build with `node tools/offline.mjs`.

Before publishing, fill all 18 display names in `tools/directory-names.json`, verify `origin/main`, and run `node tools/publish.mjs` on a clean `main` branch (or use `../webapp-kit/tools/publish-app.mjs pocket-radio --publish --auto-queue`).

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
