# Tark Commando: MVP plan

## Context

You want a 2D campaign game that plays like *Commando* (top-down, pushing up through a level, run-and-gun, grenades), with the look, gun handling, lore tone and quest progression of *Escape from Tarkov*. `/home/torosanctum/git/tark_commando` is empty, so this is a new build.

**Decisions you made**
- **Stack:** Blood game core compiled to WebAssembly, with a thin browser shell.
- **Raids:** hybrid. Commando's upward push, plus free movement, side routes, looting, limited sight and extraction.
- **Death:** carried gear is lost except the secure container. Quests, trader levels and stash are kept, and a free basic loadout is always available.
- **Art and lore:** an original world with code-generated pixel art and sound. No Tarkov names, logos or assets.

**The MVP is done when** a new player can start a campaign, finish 10 quests across 3 maps, beat the finale and see an ending, with progress surviving a page reload.

## Start here (for the building session)

**Status (2026-12-29):** planning only. No code exists and this folder is not a git repo yet. Begin at M0.

**Already installed on this machine**
- Blood 0.0.26 in `~/.blood`. Native check, lint, test, run and build all passed on a sample project.
- Clang 18.1.8 and `wasm-ld` in `~/.local/opt/llvm-18`. System Clang is 14, which is too old for Blood.
- Google Chrome, Bun and Node 24. The Playwright package is not installed in this project yet.

**Not tested yet:** building Blood to WebAssembly. M0 exists to prove it.

Neither tool is on `PATH` by default, so put this in `scripts/env.sh`:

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
| Traders | **Medic**, **Quartermaster** (guns, ammo), **Broker** (buys anything, story). 3 loyalty levels each |
| Quests | 10: kill, fetch, plant/mark, reach-and-extract, and survive objectives, in one main chain with 3 side quests |
| Guns | 6: pistol, SMG, pump shotgun, carbine, battle rifle, marksman rifle |
| Ammo | 4 calibres, 2–3 rounds each, trading damage against penetration |
| Mods | 4 slots: muzzle, optic, magazine, stock |

**Commando feel to protect:** always-readable upward direction, grenades on their own button, bunkers and gates as set pieces, fast movement and quick restarts.

**Tarkov mechanics in the MVP**
- **Ballistics:** penetration is checked against armour class and durability. Stopped rounds still do blunt damage and wear armour.
- **Guns:** magazines are items holding real rounds, plus a chambered round. There are fire modes, recoil, aim-down-sights time from ergonomics, and jams from low durability. There is no exact ammo counter; checking the magazine takes time.
- **Health:** five zones (head, thorax, stomach, arms, legs), light and heavy bleeds, fractures and pain. Healing takes time and the right item.
- **Inventory:** grid with item sizes and rotation, rig, backpack and secure container. Opening it does not pause the raid.
- **Senses:** line-of-sight fog. Gunfire and sprinting make noise that enemies investigate.
- **Extraction:** 2–3 exits per map, some conditional, plus a raid timer. Quitting mid-raid counts as a death, so closing the tab can't save your gear.

**Not in the MVP:** multiplayer, insurance, player market, hideout building, hunger/thirst, weather, skills, controller or mobile support, procedural maps.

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

**WASM interface:** `tc_open(save)`, `tc_step(h, input)`, `tc_frame(h, out)`, `tc_view(h, out)` (menu JSON), `tc_command(h, cmd, out)` (buy, move item, start raid), `tc_save(h, out)`, `tc_hash(h)`, `tc_atlas(out)`, `tc_sfx(id, out)`, `tc_close(h)`. Output calls return the size needed, so the shell can grow its buffer and retry.

**Reuse from Blood instead of writing our own**
- `std.hot` boxes for state between calls. Blood has no mutable globals; the pattern is in `site/requiem/main.blood`.
- `bench/wasm/blood/package.blood` and `bench.blood` for export packaging, including the root function that keeps exports alive. `bench/wasm/run.mjs` shows loading and buffer passing.
- `std.rand.Rng` (seeded), `std.json` derive (saves, menu views), `std.SlotMap` (entities).
- `audio` / `audio.sfx` for sound. If too heavy in WASM, use small tone and noise generators like `site/app/sfx.blood`.
- `verify` as a test dependency for property tests.

These paths are in the Blood repo, not this one. Clone it outside this project for reference: `git clone --depth 1 --branch v0.0.26 https://github.com/anomalyco/blood`. (They were read from the main branch on 2026-12-29, so details may differ slightly at the tag.)

## Milestones

Each one ends in something you can run, and doesn't count as finished until its exit check passes. I'd `git init` at M0 and commit locally at each milestone, with no remote or push.

### M0: Prove the stack (go/no-go)
- Workspace, packages, scripts. `scripts/env.sh` sets `PATH` and `BLOOD_CC`, so your shell config stays untouched.
- A box moved by keyboard, stepped in Blood and drawn in Chrome through the real interface, with 500 dummy sprites.
- **Exit check:** builds to WASM; same inputs give the same `tc_hash` natively and in WASM; step plus frame under 4 ms; memory flat over 10,000 steps.
- **If it fails:** stop and bring you the evidence. The fallback is the same architecture with a TypeScript core.

### M1: Run and gun
- Movement, sprint, mouse aim, camera leading toward the aim, tile collision, hitscan and tracer shots, grenades, destructible cover.
- Placeholder Freight Yard, basic Strays, first-pass sprites.
- **Exit check:** a scripted bot gets from spawn to the end of the map. **You playtest: does moving and shooting feel good?** Nothing gets layered on until it does.

### M2: Tarkov gunplay
- Items, calibres, magazines, chambering, reloads, fire modes, recoil, ergonomics, jams, armour, 4 mod slots, all 6 guns.
- **Exit check:** property tests hold: rounds are never created or lost across reloads, more penetration never does worse against the same armour, and a mod changes only its listed stats.

### M3: Health, senses and enemies
- Zones, bleeds, fractures, medical items, line-of-sight fog, noise.
- AI states: patrol, investigate, engage, take cover, flank, flee. All enemy types except the boss.
- **Exit check:** AI scenario tests (hears a shot and investigates, loses sight and searches). 60 active enemies stay inside the 4 ms budget.

### M4: Loot and extraction
- Grid inventory, containers, bodies, rig, backpack, secure container, exits, raid timer, death and extraction results.
- **Exit check:** property tests show items never overlap, duplicate or vanish. A full raid can be won and lost. **You playtest: is there tension in "leave now or push on"?**

### M5: Bunker and campaign systems
- Stash, traders, loyalty, buy/sell/repair, loadout and modding screens, quest engine, free basic loadout.
- Versioned saves in the browser, with export and import to a file.
- **Exit check:** end-to-end test: accept quest → raid → extract → hand in → reward → reload page → state intact. Closing the tab mid-raid loses carried gear.

### M6: Campaign content
- All 3 maps, 10 quests, boss, finale, ending, trader dialogue and found notes.
- **Exit check:** content tests pass (every quest can be completed, every reference exists, every exit is reachable, nothing sells for more than it costs). A bot completes the campaign from a new save.

### M7: Look, sound and first-time experience
- Final generated art: muted palette, muzzle flash, casings, blood, wet concrete, lighting. Gun, impact, footstep and ambient sound.
- Tutorial prompts, settings (volume, key bindings, screen shake), pause and results screens.
- **Exit check:** screenshot tests of every screen. You review the look and sound.

### M8: Balance and release build
- Tune economy, lethality and difficulty using bulk bot raids plus your playtests. Fix bugs, write the README, build a static folder that can go on any web host.
- **Exit check:** the MVP definition above, played by you from a clean browser profile.

**Critical path:** M0 → M1 → M2 → M3 → M4 → M5 → M6 → M8. Art and sound (M7) can start any time after M1.

**Time:** very roughly 1–2 hours of my working time in total, including builds, tests and fixes. The real pace is set by your playtests at M1, M4, M7 and M8.

## Main risks

| Risk | Response |
|---|---|
| Blood is pre-alpha: compiler bugs, breaking changes | Version pinned; M0 tests the riskiest parts first; JavaScript contains no rules, so the core stays portable |
| A Blood runtime trap kills the WASM instance | Save on every bunker action; show a crash screen that exports the replay log |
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
