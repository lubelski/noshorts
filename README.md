# NoShorts

<img src="assets/mascot.png" width="192" alt="A relaxed capybara in three-quarter view wearing a teal Hawaiian shirt and no shorts">

**Less scrolling. More subscriptions.**

A tiny Manifest V3 Chrome extension for desktop YouTube:
- Home (including the YouTube logo) redirects to Subscriptions; Home sidebar entries are hidden.
- The English “Most relevant” shelf on Subscriptions is hidden, leaving the chronological feed.
- Shorts shelves, cards, sidebar entries, and linked channel tabs are hidden.
- Direct Shorts video links open in the standard player; timestamps are preserved.
- No settings, analytics, storage, backend, remote code, or background worker.

## Install locally

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this repository's **extension** directory.
4. Reload existing YouTube tabs. Disable overlapping YouTube-customization extensions while testing.

Keep that folder in place. After changing files, click **Reload** on NoShorts in
Chrome's extension manager, then reload YouTube. Disable or remove it there to undo.

Desktop `youtube.com` and `www.youtube.com` only; Chrome 111+.
Subscriptions requires signing into YouTube. Signed-out users see YouTube's
normal sign-in prompt. This extension does not bypass login.

## Development

Node 20+ and Python 3 are needed only for development, not installation.

```sh
npm ci
npx playwright install chromium
npm test
npm run package
```

The zip is written to `dist/NoShorts-<version>.zip`, with manifest.json at its root.
Tests load the actual unpacked extension into Chromium and use intercepted
YouTube HTML fixtures. They cover redirects, SPA navigation, browser Back,
dynamic/recycled tiles, and keeping regular videos and unrelated sites intact.

The original mascot is editable in `assets/mascot.svg`. To regenerate PNGs:
```sh
node scripts/render-logo.js
uv run --no-project scripts/icons.py
```

## Scope and maintenance

YouTube regularly changes its HTML and experiments with different layouts.
Shorts selectors are structural, not English-text based, and CSS handles lazy-loaded
Shorts. A batched DOM observer identifies the English “Most relevant” shelf by its
heading, only on Subscriptions. Other interface languages are not yet supported
for that shelf. New layouts can need new selectors.
Ask and Create controls are found in layers: a main-world script reads YouTube's
own component data (the spark icon, the Ask panel ID, the plus icon), and CSS
falls back to language-independent attributes and then English labels. Any one
layer is enough to hide a control.
A Short presented solely as a regular watch link without Shorts markup may not
be detected. Mobile YouTube, embedded players, and the mobile app are not supported.

Live signed-out checks complement the fixture tests. Signed-in Subscriptions,
History, channel layouts, and account-specific experiments still need manual
testing in your own Chrome profile before store submission.

## Chrome Web Store

See [store/listing.md](store/listing.md) for listing copy and
[PRIVACY.md](PRIVACY.md) for the privacy statement.

### Releasing

Merge to main. When a merge changes `extension/`, the
[Test and publish](.github/workflows/release.yml) workflow runs the tests,
builds the zip, uploads it to the Chrome Web Store, and submits it for review.
Chrome updates installs after Google approves it. Each upload also gets a
GitHub release with the zip.

The workflow sets the version itself: major.minor from `manifest.json`, and
the workflow's run number as the patch. To start a new minor series, change
major.minor in `manifest.json`. Don't edit the patch number by hand.

The upload uses [chrome-webstore-upload-cli](https://github.com/fregante/chrome-webstore-upload-cli)
and needs these repository secrets. Until they are set, the workflow skips the
upload with a warning.

| Secret | Where it comes from |
|---|---|
| `CWS_EXTENSION_ID` | The item's ID in the Chrome Web Store Developer Dashboard |
| `CWS_PUBLISHER_ID` | Developer Dashboard, Settings |
| `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN` | A Google Cloud OAuth client. Follow [the keys guide](https://github.com/fregante/chrome-webstore-upload-keys). Publish the OAuth consent screen, or the refresh token expires after about 7 days. |

To publish without a code change, run the workflow by hand from the Actions tab.
