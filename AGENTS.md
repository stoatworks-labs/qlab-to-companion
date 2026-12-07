# AGENTS.md — qlab-to-companion

Onboarding for an LLM working on this repo. `README.md` says what the tool is; this is
what you need before editing it.

## What this is

A hosted browser tool at `qlab-to-companion.stoatworks-labs.com`. The user lists Companion
commands; it writes an AppleScript that creates one QLab Network cue per OSC message. A
hand-written static page: no framework, no build, no server. A Cloudflare Worker serves
`site/` as static assets (`wrangler.toml`).

## Layout

```
site/index.html      the page
site/style.css       the tool's own styles: tokens only, no hex values
site/builder.js      commands -> OSC messages -> AppleScript. No DOM. Tested.
site/app.js          settings, grid, command list, output pane, localStorage
tests/               node --test, loads site/builder.js as the page does
docs/screenshots/    the image the README and the website use
```

Everything in `site/` is published. Don't put anything there a visitor shouldn't be served.

## Vendored, never edited here

Five files in `site/` are copies written by `stoatworks-backend`'s sync scripts. Change
the master there and re-sync:

| File | Master | Script |
|---|---|---|
| `stoatworks-theme.css` | `theme/` | `scripts/sync-theme.sh` |
| `about.js`, `about-data.js` | `about/`, and the website's `projects.json` | `scripts/sync-about.py` |
| `support-footer.js` | `support-footer/` | `scripts/sync-support-footer.sh` |

`support-footer-version.js` is the same file pmse-to-wwb carries: it hands the footer the
version out of `about-data.js`, because this page has no build to stamp one in.
`.github/FUNDING.yml` and `.github/ISSUE_TEMPLATE/` are generated from the backend too.

The version the About dialog shows is `package.json`'s, read at sync time. Bump it there,
then re-run `sync-about.py --apply --only qlab-to-companion`.

## Where the facts come from

- **Companion's OSC paths** were read out of Companion 5.1.2's own bundle (the `addPath`
  calls in `main.js`), not from memory or the docs. The full list is the table in the
  README. There is no path that runs an action directly; don't add one because it seems
  like there should be.
- **QLab 5's AppleScript terms** come from `sdef /Applications/QLab.app` on 5.5.10. The
  Network cue's message is `custom string` (`custom message` is the deprecated QLab 4
  name), its patch is `network patch number`, and the group modes are `timeline`,
  `start_first_and_enter` and `start_first`.
- **QLab 4's terms** (`patch`, `osc message type`, `custom message`, `fire_all`,
  `fire_first_enter_group`, `fire_first_go_to_next_cue`) were written without a copy of
  QLab 4 or its dictionary to check against, and are unverified. The README and the website say so. Keep saying so until someone has run
  it on QLab 4.

## Invariants

- **`builder.js` stays free of the DOM.** The tests `require` it under Node, and the
  osacompile test is the only check that QLab will accept the script.
- **The osacompile test only runs on a Mac with QLab 5 in /Applications.** It skips in CI.
  Run `npm test` locally after touching `buildScript`.
- **Compiling is not running.** Nothing here has driven a live workspace. Don't upgrade
  the status claims in the README or on the website without doing that.
- **Text arguments are wrapped in double quotes for QLab**, and a double quote inside the
  text is swapped for a typographic one, with a warning on the row. QLab's handling of an
  escaped quote inside a custom string wasn't verified, which is why it's swapped.
- **Saved lists must keep loading.** The list lives in `localStorage` under
  `qlab-companion-builder.v1`. If a command's shape changes, convert old ones on load.
- **`main button`, not `button`, in style.css.** The theme is in a cascade layer, so a
  bare `button {}` rule here would beat the navy bar's button styles.

## Deploying

`.github/workflows/deploy.yml` deploys on every push to main that touches something a
visitor sees, and needs the `CLOUDFLARE_API_TOKEN` secret and the `CLOUDFLARE_ACCOUNT_ID`
variable on the repo. By hand: `cf-run npx wrangler deploy` from a checkout. Never
`wrangler login`.

## On the website

Listed in `stoatworks-website`: `src/data/projects.json` (the project),
`src/data/webtools.json` (the hosted tool) and `src/data/webtools-copy.ts` (its page copy).
A change to what the tool can do, or to what has been tested, belongs in all three and in
the README. Copy follows `stoatworks-backend/docs/VOICE.md`.
