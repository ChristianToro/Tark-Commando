# Tark Commando: MVP plan

## Context

You want a 2D campaign game that plays like *Commando* (top-down, pushing up through a level, run-and-gun, grenades), with the look, gun handling, lore tone and quest progression of *Escape from Tarkov*. `/home/torosanctum/git/tark_commando` is empty, so this is a new build.

**Decisions you made**
- **Stack:** Blood game core compiled to WebAssembly, with a thin browser shell.
- **Raids:** hybrid. Commando's upward push, plus free movement, side routes, looting, limited sight and extraction.
- **Death:** everything carried is lost, including fetched quest items, which respawn on the next raid. Stash, trader levels and non-item quest progress (kill counts, planted markers) are kept, and a free basic loadout is always available. The secure container is planned for a later build; see `BACKLOG.md`.
- **Backtracking:** the camera scrolls freely and you can go back down the map. A few scripted reinforcements arrive; there are no endless respawns.
- **Hit zones:** a seeded weighted roll. Steady aim at close range improves head odds, and some weapon types favour particular zones.
- **Lethality:** head or thorax at zero kills; limbs at zero cripple. An unarmoured player survives about 3–5 pistol hits.
- **Fog:** hides loot only. Enemies are always visible, mildly obscured by fog when out of line of sight. Terrain is always visible.
- **Leaving a raid:** pausing is allowed. A detected crash restores your pre-raid gear. Every other exit, including closing the tab, is death.
- **Ending:** the 7 main quests unlock the finale. The 3 side quests are optional.
- **Loyalty:** earned from quests only. Purchases will count in a later build; see `BACKLOG.md`.
- **Art and lore:** an original world with code-generated pixel art and sound. No Tarkov names, logos or assets.

**The MVP is done when** a new player can start a campaign, finish the 7 main quests across 3 maps, beat the finale and see an ending, with progress surviving a page reload. The 3 side quests must also be completable.

## Start here (for the building session)

**Status (2026-12-29):** M0 is done and every exit check passed, so the stack is a go. M1 is done: its automated checks passed, and the playtest confirmed that moving and shooting feel good. M2 is done: its property tests hold and every check passes. M3 is done: its scenario, fog, hit-zone and 60-enemy budget tests all pass, but its balance has only been played by the bot so far. M4 is done: its property tests hold, the bot both wins and loses full raids, and the playtest was satisfactory. M5 is built: its end-to-end test passes, and the bot plays whole campaigns, trading and handing in quests between raids. Its economy has only been played by the bot, which goes broke fairly often; that is M8's to tune. M6 is built: its content tests pass, and the bot wins the campaign from a new save on the seven main quests alone (60 campaigns out of 60, in 7 to 19 raids). Both new maps have been played by hand in practice raids, and the difficulty was judged good. M7 is next. Feel values are the constants at the top of `core/sim/world.blood` and `core/sim/body.blood`, and the tables in `core/content/arsenal.blood` (guns) and `core/content/roster.blood` (enemies). The repo is on GitHub, with one branch per milestone.

**The practice raid:** M2's stand-in loadout (all six guns, and X cycling ready-made kits) lives on at `?practice`, where nothing is at stake. Most browser tests and recorded raids use it. Aiming took over right click, so grenades are on G, Space or middle click.

**Stand-ins from M3, to replace later:** one key (H) treats the most urgent wound with the right item. Half of any limb or stomach damage also reaches the thorax, which is what keeps an unarmoured player to about 3–6 weak pistol hits. Enemies have hit zones and can be crippled, but they don't bleed or heal.

**Decisions and stand-ins from M4:** bag actions travel in the recorded input (now 16 bytes), not through `tc_command`, so a replay includes them; `tc_command` is only for the bunker. A reload may use magazines from the backpack as well as the chest rig. Running out of time loses the raid, like dying.

**Decisions from M5:** the currency is scrip. The free loadout is a worn pistol lent to anyone who sets off without a gun; what is carried out is theirs. Two long guns and a pistol can be carried. Trust with a trader is one level per quest done for them, up to three. Marking a place takes standing on it, like leaving by an exit. Kills and marks count even if you die; reaching a place only counts if you get out of the same raid. Injuries heal between raids. Orders in the bunker are eight 32-bit words, not text, and `tc_open` takes text. Four quests are in, all on Freight Yard; M6 added the rest. The save is in the browser's local storage and is written after every bunker order, on setting off and as soon as a raid ends. A crash of the whole browser tab can't be told from closing it, so that counts as leaving.

**Decisions from M6:** the main quests are 1 to 7 and the optional ones 8 to 10, one per trader. Pump Station opens after quest 4 and Cordon Gate after quest 6. There is no separate finale map: once the main quests are done, the boss (Colonel Rask) is at Cordon Gate and its far gate opens when he dies. Walking out through it is the ending, and the campaign can be played on afterwards. Every map has the same three kinds of way out under its own names and rules (`core/content/maps.blood`). Quest goals without a place count on any map. Notes are read by walking up to them and are kept even if you die, but not if you leave mid-raid. Saves from M5 still open.

**What M6 taught the bot:** in campaigns it now sidesteps rounds, backs off when hurt, sells what it doesn't need, scavenges the near end of the yard when it is broke, and leaves other loot until it has the quest item, since full bags were making it leave that behind. A person can hit that last one too: worth watching in playtests. It ends campaigns rich, so prices are still M8's to tune. `build/replay tour SEED` plays a whole campaign and reports every raid.

**Suggested order for M7:** (1) tutorial prompts, and locked maps shown greyed out in the bunker with the quest that opens each (today they are simply missing, which confused the first player); (2) settings; (3) final pause and results screens, and replay log export on the crash screen, which the risk table calls for and nothing does yet; (4) final art and sound; (5) screenshot tests of every screen, last.

**Already installed on this machine**
- Blood 0.0.26 in `~/.blood`. Native check, lint, test, run and build all passed on a sample project.
- Clang 18.1.8 and `wasm-ld` in `~/.local/opt/llvm-18`. System Clang is 14, which is too old for Blood.
- Google Chrome, Bun and Node 24. Playwright is a dev dependency in `e2e/`.

**Commands:** `scripts/dev.sh` builds and serves the game; `scripts/check.sh` runs every check.

Neither tool is on `PATH` by default. `scripts/env.sh` sets this up:

```sh
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC="$HOME/.local/opt/llvm-18/usr/lib/llvm-18/bin/clang"
export BLOOD_WASM_LD="$HOME/.local/opt/llvm-18/usr/lib/llvm-18/bin/wasm-ld"
```

**Before writing any Blood,** read `~/.blood/default/share/skill/SKILL.md` and its `references/` folder. They match the installed version; the copies on GitHub's main branch are newer. `blood guide ffi`, `testing`, `packages` and `perf` cover exports, tests, manifests and speed.

**WASM build command, from the docs:** `blood build <entry> --emit cdylib --target wasm32-unknown-unknown -o <file>.wasm`

## The game

**Core loop (raids of 6–10 minutes):** Bunker (stash, traders, quests) → pick map and loadout → raid → extract or die → sell, repair, hand in quests → unlock better gear and the next map.

**Setting (names are placeholders):** The *Karelin Strip*, a sealed industrial port. The *Halden Group* ran something there, the evacuation failed, and the cordon closed. You are a contractor left inside, working for three fixers to earn a way out.

| Element | MVP content |
|---|---|
| Maps | **Freight Yard** (tutorial push), **Pump Station** (interiors, side routes), **Cordon Gate** (finale) |
| Enemies | Stray (weak, panics), Raider (uses cover, flanks), Custodian (armoured), marksman, machine-gun nest, 1 boss |
| Traders | **Medic**, **Quartermaster** (guns, ammo), **Broker** (buys anything, story). 3 loyalty levels each, earned from quests |
| Quests | 10: a main chain of 7 plus 3 optional side quests. Objectives: kill, fetch, plant/mark, reach-and-extract, survive |
| Guns | 6: pistol, SMG, pump shotgun, carbine, battle rifle, marksman rifle |
| Ammo | 4 calibres, 2–3 rounds each, trading damage against penetration |
| Mods | 4 slots: muzzle, optic, magazine, stock |

**Commando feel to protect:** always-readable upward direction, grenades on their own button, bunkers and gates as set pieces, fast movement and quick restarts.

**Tarkov mechanics in the MVP**
- **Ballistics:** penetration is checked against armour class and durability. Stopped rounds still do blunt damage and wear armour.
- **Guns:** magazines are items holding real rounds, plus a chambered round. There are fire modes, recoil, aim-down-sights time from ergonomics, and jams from low durability. There is no exact ammo counter; checking the magazine takes time.
- **Hit zones:** each hit rolls a zone from the seeded RNG. Base weights are per-weapon data, adjusted by aim steadiness and range.
- **Health:** five zones (head, thorax, stomach, arms, legs). Head or thorax at zero kills; limbs at zero cripple. Light and heavy bleeds, fractures and pain. Healing takes time and the right item.
- **Inventory:** grid with item sizes and rotation, rig and backpack. Opening it does not pause the raid; the separate pause screen does.
- **Senses:** line-of-sight fog hides loot and mildly obscures enemies without hiding them. Gunfire and sprinting make noise that enemies investigate.
- **Extraction:** 2–3 exits per map, some conditional, plus a raid timer. Pausing is allowed. Quitting or closing the tab mid-raid counts as a death; a detected crash restores pre-raid gear. The save records the pre-raid loadout and a raid-active flag at raid start, and the crash handler marks the crash. An active raid with no crash mark on load is a death.

**Not in the MVP:** secure container, loyalty from purchases, multiplayer, insurance, player market, hideout building, hunger/thirst, weather, skills, controller or mobile support, procedural maps.

## Architecture

```
tark_commando/
  workspace.blood            pins toolchain 0.0.26
  core/                      pure game logic: caps [], no FFI, fully testable natively
    math/                    fixed-point, trig table, geometry, seeded RNG
    sim/                     world, movement, ballistics, weapon, health, ai, vision, noise, loot
    meta/                    items, grid inventory, stash, traders, quests, campaign, save
    content/                 item, enemy, trader, quest tables; maps as ASCII block strings
    art/  sfx/               generates sprite atlas pixels and sound samples
    view/                    world → packed draw list; menus → JSON
  wasm/                      @export functions only (tc_*)
  web/                       index.html, loader, canvas renderer, input, audio, DOM menus
  scripts/                   env.sh, build.sh, dev.sh, check.sh
  e2e/                       Playwright smoke tests, native/WASM parity
```

**Rules that keep this safe**
- **All game rules live in Blood.** JavaScript only draws, plays sound, reads input and shows menus. If Blood proves unworkable, only `core/` needs porting.
- **Deterministic simulation:** fixed 60 Hz steps, integer fixed-point positions (1/256 px), one seeded RNG. Seed plus input log replays any raid exactly, which gives us regression tests and bug reports.
- **Content is Blood tables**, so the compiler checks it and tests validate it. No runtime file parsing.
- **Rendering:** Canvas 2D at 480×270, integer-scaled. Blood writes a packed list of sprites, lines and vision polygons.

**WASM interface:** `tc_open(text)`, `tc_step(h, input)`, `tc_frame(h, out)`, `tc_view(h, out)` (menu JSON), `tc_command(h, order)` (buy, move item, start raid), `tc_save(h, out)`, `tc_hash(h)`, `tc_atlas(out)`, `tc_sfx(id, out)`, `tc_close(h)`. Output calls return the size needed, so the shell can grow its buffer and retry.

**Reuse from Blood instead of writing our own**
- `std.hot` boxes for state between calls. Blood has no mutable globals; the pattern is in `site/requiem/main.blood`.
- `bench/wasm/blood/package.blood` and `bench.blood` for export packaging, including the root function that keeps exports alive. `bench/wasm/run.mjs` shows loading and buffer passing.
- `std.rand.Rng` (seeded), `std.json` derive (saves, menu views), `std.SlotMap` (entities).
- `audio` / `audio.sfx` for sound. If too heavy in WASM, use small tone and noise generators like `site/app/sfx.blood`.
- `verify` as a test dependency for property tests.

These paths are in the Blood repo, not this one. Clone it outside this project for reference: `git clone --depth 1 --branch v0.0.26 https://github.com/anomalyco/blood`. (They were read from the main branch on 2026-12-29, so details may differ slightly at the tag.)

## Milestones

Each one ends in something you can run, and doesn't count as finished until its exit check passes. Commit at each milestone.

### M0: Prove the stack (go/no-go)
- Workspace, packages, scripts. `scripts/env.sh` sets `PATH`, `BLOOD_CC` and `BLOOD_WASM_LD`, so your shell config stays untouched.
- A box moved by keyboard, stepped in Blood and drawn in Chrome through the real interface, with 500 dummy sprites.
- **Exit check:** builds to WASM; same inputs give the same `tc_hash` natively and in WASM; step plus frame under 4 ms at the 95th percentile, in Chrome on this development machine; memory flat over 10,000 steps.
- **If it fails:** stop and bring you the evidence. The fallback is the same architecture with a TypeScript core.

### M1: Run and gun
- Movement, sprint, mouse aim, camera leading toward the aim, tile collision, hitscan and tracer shots, grenades, destructible cover.
- Placeholder Freight Yard, basic Strays, first-pass sprites.
- **Exit check:** a scripted bot gets from spawn to the end of the map. **You playtest: does moving and shooting feel good?** Nothing gets layered on until it does.

### M2: Tarkov gunplay
- Items, calibres, magazines, chambering, reloads, fire modes, recoil, ergonomics, jams, armour, 4 mod slots, all 6 guns.
- **Exit check:** property tests hold: rounds are never created or lost across reloads, more penetration never does worse against the same armour, and a mod changes only its listed stats.

### M3: Health, senses and enemies
- Hit-zone rolls, health zones, bleeds, fractures, medical items, line-of-sight fog, noise.
- Raid bot: a reusable player bot that fights, heals and reaches a goal. It grows with M4 (loot, extract) and M5 (trade, quests), and M6 and M8 depend on it.
- AI states: patrol, investigate, engage, take cover, flank, flee. All enemy types except the boss.
- **Exit check:** AI scenario tests (hears a shot and investigates, loses sight and searches). 60 active enemies stay inside the 4 ms budget. The raid bot can cross Freight Yard against live enemies. Hit-zone rolls match their weights, and fog never hides an enemy.

### M4: Loot and extraction
- Grid inventory, containers, bodies, rig, backpack, exits, scripted reinforcements, raid timer, pause, death and extraction results.
- **Exit check:** property tests show items never overlap, duplicate or vanish. A full raid can be won and lost. **You playtest: is there tension in "leave now or push on"?**

### M5: Bunker and campaign systems
- Stash, traders, loyalty, buy/sell/repair, loadout and modding screens, quest engine, free basic loadout.
- Versioned saves in the browser, with export and import to a file. Restoring an old export to undo a death is accepted for a single-player game.
- **Exit check:** end-to-end test: accept quest → raid → extract → hand in → reward → reload page → state intact. Closing the tab mid-raid loses carried gear; a forced crash restores it.

### M6: Campaign content
- All 3 maps, 10 quests, boss, finale, ending, trader dialogue and found notes.
- **Exit check:** content tests pass (every quest can be completed, every reference exists, every exit is reachable, nothing sells for more than it costs). A bot completes the campaign from a new save using only the 7 main quests.

### M7: Look, sound and first-time experience
- Final generated art: muted palette, muzzle flash, casings, blood, wet concrete, lighting. Gun, impact, footstep and ambient sound.
- Tutorial prompts, settings (volume, key bindings, screen shake), final pause and results screens.
- **Exit check:** screenshot tests of every screen. You review the look and sound.

### M8: Balance and release build
- Tune economy, lethality and difficulty using bulk bot raids plus your playtests. Fix bugs, write the README, build a static folder that can go on any web host.
- **Exit check:** the MVP definition above, played by you from a clean browser profile.

**Critical path:** M0 → M1 → M2 → M3 → M4 → M5 → M6 → M7 → M8. Art and sound can start any time after M1, but M7's tutorial, settings and results screens must be done before M8.

**Time:** very roughly 1–2 hours of my working time in total, including builds, tests and fixes. The real pace is set by your playtests at M1, M4, M7 and M8.

## Main risks

| Risk | Response |
|---|---|
| Blood is pre-alpha: compiler bugs, breaking changes | Version pinned; M0 tests the riskiest parts first; JavaScript contains no rules, so the core stays portable |
| A Blood runtime trap kills the WASM instance | Save on every bunker action; restore pre-raid gear after a mid-raid crash; show a crash screen that exports the replay log |
| Two genres fight each other (fast vs. careful) | Feel playtests at M1 and M4 before content is built; lethality and speed are data values |
| Generated art looks amateurish | Tight palette, small sprites, lighting carries the mood; the atlas can later be swapped for drawn art |
| Scope growth | New ideas go in `BACKLOG.md` until M8 |

## Verification

`scripts/check.sh` runs at every milestone, with independent parts in parallel:
1. `blood check`, `blood lint` and `blood test`: unit, property and content tests on `core/`.
2. Replay tests: recorded raids must end with the same hash, natively and in WASM.
3. WASM build, then Playwright in Chrome: boot, play a scripted raid, use the menus, reload the save, and fail on any console error.
4. Performance: step plus frame time, and flat memory over a long run.

To play it yourself: `scripts/dev.sh`, then open the printed local address in your Windows browser.
