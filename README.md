# QLab to Companion

> **AI-assisted project.** This codebase was created with Claude (Anthropic), directed and reviewed by a human author.

Writes the AppleScript that fills a QLab workspace with Network cues for
[Bitfocus Companion](https://bitfocus.io/companion). You click the buttons you want on a
grid, say what each cue should do, and it gives you a script. Run the script once and the
cues are in your workspace, named and in order.

**Use it in your browser: <https://qlab-to-companion.stoatworks-labs.com>**

![QLab to Companion with its example cues loaded](docs/screenshots/qlab-to-companion.png)

## Why

QLab can press Companion's buttons over OSC, and it's a good way to hang a switcher
recall or a lighting look off a sound cue. The catch is that every one is a Network cue
with a path like `/location/2/1/3/press` that somebody has to type, and the somebody is
usually me, during the tech, getting row and column the wrong way round.

## What it makes

For each line in your list, one Network cue (two for a hold):

| Action | OSC message |
|---|---|
| Press and release | `/location/<page>/<row>/<column>/press` |
| Press down, release | `/location/<page>/<row>/<column>/down`, `…/up` |
| Hold, then release | a `down` cue that auto-continues into an `up` cue, with the hold time as its pre-wait |
| Rotate left, rotate right | `/location/<page>/<row>/<column>/rotate-left`, `…/rotate-right` |
| Set step | `/location/<page>/<row>/<column>/step <n>` |
| Set button text | `/location/<page>/<row>/<column>/style/text "<text>"` |
| Set text colour, background colour | `/location/<page>/<row>/<column>/style/color <r> <g> <b>`, `…/style/bgcolor <r> <g> <b>` |
| Set custom variable | `/custom-variable/<name>/value <value>` |
| Rescan USB surfaces | `/surfaces/rescan` |
| Custom OSC message | whatever you type |

Rows and columns count from 0, as Companion shows them. There's a switch for Companion 2,
which numbered its buttons 1 to 32 under `/press/bank/<page>/<button>` and has no path for
rotation, steps or custom variables.

The cues can be numbered with a prefix, coloured, and put in one group, either a timeline
that fires them all or a list you step through. Each cue can have a pre-wait.

## Before you run the script

1. In Companion, turn on the OSC listener under Settings → Protocols. The default port is 12321.
2. In QLab, open Settings → Network and make a patch of type **OSC message** pointing at the
   Companion machine on port 12321 (`localhost` if it's the same Mac). Tell the tool which
   patch number it is. A script can't create the patch for you.
3. Open your workspace, select the cue the new ones should follow, and run the script from
   Script Editor, or paste it into a Script cue and fire that once.

## What it can't do

Companion's OSC listener takes button presses, button styles and custom variables, and
that's all it takes. There's no message that runs a module's action directly. If you want
QLab to fire something that isn't on a button, set a custom variable from QLab and have a
Companion trigger act when it changes.

## Status

An early preview.

- The QLab 5 script compiles against the scripting dictionary of QLab 5.5.10, and the tests
  do that on any Mac with QLab 5 installed.
- The OSC paths are the ones Companion 5.1.2's listener registers.
- I haven't yet run a script in a workspace and watched the cues fire at a real Companion.
  Try it on a copy of your show file first.
- The QLab 4 script uses QLab 4's property names as best they're remembered, and hasn't
  been near a copy of QLab 4 to check them.

If it works for you, or it doesn't, [open an issue](https://github.com/stoatworks-labs/qlab-to-companion/issues).

## Running it yourself

It's a hand-written page with no build step. Serve `site/` with anything:

```bash
npm run serve    # http://localhost:4321
npm test         # the builder, under Node
```

`site/builder.js` turns the list into OSC messages and AppleScript and has no DOM in it;
`site/app.js` is the page. See [AGENTS.md](AGENTS.md) for the rest.

## Licence

MIT. See [LICENSE](LICENSE). QLab is a trademark of Figure 53 and Companion is a Bitfocus
project; this tool isn't affiliated with either.
