# Copper-9 Survival — Character Combat Skills

Seven project files for the GitHub Pages project.

## Character-specific combat
- Worker Drone: Overcharge Shot (stuns nearby targets)
- Uzi: Railgun Burst (high-damage long-range shot)
- N: Guardian Dash (forward dash and close-range strike)
- V: Frenzy Lunge (fast forward lunge and strike)
- J: Precision Volley (long-range burst)
- Doll: Solver Snare (area damage and brief stun)
- Cyn: Absolute Solver Pulse (wide-area damage and stun)

Press **Q** on keyboard or tap **SKILL** on mobile. Regular attacks use the ATTACK button/click.

## Co-op (2 players)
Both open the same game link. One picks PLAY CO-OP → HOST A ROOM, the other types the code and taps JOIN.
The host's device runs the enemies and objectives, so the host should keep the game on screen.
Uses PeerJS's free public server to connect. Some mobile or school networks block this kind of connection.

## Survival systems
- Red circles warn before enemy attacks. Bosses slam (jump or run) and enrage at half health.
- Crawlers are weak to melee, sentries to ranged, brutes to skills.
- Scrap buys armor, damage and sprint upgrades in the pause menu.
- The main-menu Starting Weapon Locker has character-specific weapons in each drone’s signature color. Earn scrap in missions to unlock alternate weapons, then equip one as that character’s starting weapon. Unlocks and loadouts save in the browser.
- Level, scrap, upgrades and the current objective save automatically in the browser.
- Easy / Normal / Hard, graphics Low / Medium / High, separate effects volume.

## Character appearance
The built-in procedural models have more character-specific silhouettes and outfit details: Uzi’s hood and purple hair, N’s pilot cap and pale hair, V’s long blonde hair, J’s corporate uniform, Doll’s red outfit and hair, and Cyn’s pale hair, bow and dark dress. The body now has reverse-bent, digitigrade-style legs with articulated knees, angled shin pistons, ankle hinges and pointed split-toe feet. Character-specific hair, wings, eyes and outfit details are layered on top. These are procedural game models rather than exact studio assets; custom GLB models can provide still closer show accuracy.

## Your own models and sounds
See `assets/README.md`. Upload the `assets` folder to GitHub along with the other files.

## Camera and menus
- Third-person follow camera: swings in behind the drone as you move, and pulls in so buildings don't block the view.
- Mouse or finger drag to look, scroll wheel to zoom.
- Pause menu (Esc / Ⅱ): look sensitivity, camera distance, follow on/off, invert up/down.

## Maps and missions
Fallen City, Assembly Works, Server Citadel, Frostbite Outpost, Disassembly Plant, Null Research Lab and Absolute Facility. Each sector now has its own mission chain with different interactions, collection tasks, defense events, enemy hunts and boss objectives. Beat a map to unlock the next (saved in the browser). New maps go in the `MAPS` list at the top of `game.js`. Cyn stays hidden in character selection until the boss in Absolute Facility is defeated; that unlock is saved in the browser. Map checkpoints are saved separately for each map.

## Music
Original menu, gameplay and boss tracks generated in `game.js` (no audio files). Music starts after the first click or key press.

## Menu song
Add `knife-dance.mp3` next to `index.html` (used with permission from Glitch, per the project owner). Without the file, the built-in menu music plays.
