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
Uses PeerJS for room discovery and WebRTC for gameplay. Direct connections work on many home networks, but some routers and mobile carriers use restrictive/symmetric NAT. For reliable play between different houses, configure a TURN relay:

1. Create a TURN credential with a provider such as [Metered TURN](https://www.metered.ca/).
2. In its dashboard, open the credential and copy the **credential-scoped Get TURN Credential URL / API key URL** (not your account secret key). Metered's URL format is `https://YOUR-APP.metered.live/api/v1/turn/credentials?apiKey=YOUR_CREDENTIAL_SCOPED_KEY`.
3. In `index.html`, find `window.COPPER9_TURN_URL` near the bottom and set it to that URL, keeping the quotes. Example: `window.COPPER9_TURN_URL = 'https://YOUR-APP.metered.live/api/v1/turn/credentials?apiKey=YOUR_KEY';`
4. Upload the updated project to GitHub Pages. Both players open the same updated link; one hosts and sends the five-character room code to the other.

The browser fetches the ICE/TURN server list when hosting or joining. TURN relays traffic when a direct connection cannot be made. Metered's credential-scoped key is intended for client-side use; never put an account-wide secret key in the game. A TURN provider may have usage limits or charges. Without a TURN URL, the game falls back to STUN/direct connection, which may still fail across some home networks.

## Survival systems
- Red circles warn before enemy attacks. Bosses slam (jump or run) and enrage at half health.
- Crawlers are weak to melee, sentries to ranged, brutes to skills.
- Scrap buys armor, damage and sprint upgrades in the pause menu.
- The main-menu Starting Weapon Locker has character-specific weapons in each drone’s signature color. Earn scrap in missions to unlock alternate weapons, then equip one as that character’s starting weapon. Unlocks and loadouts save in the browser.
- Level, scrap, upgrades and the current objective save automatically in the browser.
- Easy / Normal / Hard, graphics Low / Medium / High, separate effects volume.

## Character appearance
The built-in procedural models now use a more cinematic, rounded 3D look inspired by the supplied character lineup: layered sculpted-looking hair locks, fuller silhouettes, glossy dark face visors, bright character-colored eyes, metallic shell details and more distinct outfits. Uzi has a dark beanie and layered violet hair; N has a pilot cap and fluffy pale hair; V has swept blonde locks and wings; J has a neat silver bob and corporate trim; Doll has layered crimson hair and a dark red outfit; Cyn has long pale hair, a large black bow, dark dress details and glowing X-shaped Solver eyes. Reverse-bent digitigrade legs, articulated knees, angled shin pistons and pointed split-toe feet are retained. These remain procedural models rather than exact studio assets; custom GLB models can provide still closer show accuracy.

## Your own models and sounds
See `assets/README.md`. Upload the `assets` folder to GitHub along with the other files.

## Camera and menus
- Third-person follow camera: swings in behind the drone as you move, and pulls in so buildings don't block the view.
- Mouse or finger drag to look, scroll wheel to zoom.
- Pause menu (Esc / Ⅱ): look sensitivity, camera distance, follow on/off, invert up/down.

## Maps and missions
Every map has two buildings you can walk into and its own mission chain: finding items behind inner walls, carrying them between buildings, reading a note and using switches in its order, clearing guards, and holding a room. Missions are in `quests.js`; buildings and walls are in `places.js`. Elliott Estate is entirely indoors: find the key, find the hidden door, then face the boss. Beat a map to unlock the next.

## Music
Original menu, gameplay and boss tracks generated in `game.js` (no audio files). Music starts after the first click or key press.

## Menu song
Add `knife-dance.mp3` next to `index.html` (used with permission from Glitch, per the project owner). Without the file, the built-in menu music plays.


## Optional world events (added in this update)

While a single-player sector is active, a distress signal can periodically appear.
It creates a glowing supply cache at a location away from the player. In offline
play, two additional hostiles guard the cache. Interact with the cache to earn
8–12 scrap and 65 XP. The event is optional and does not replace or block the
main sector objectives. The existing two-player co-op flow is left unchanged.

## Map editor (Studio Owner only)
Sign in on the main menu, start a map in single player, then open Pause and tap MAP EDITOR.
Tap to select, drag to move, and use the buttons to add, resize, rotate or delete buildings, shapes and enemy spawns.
SAVE FOR EVERYONE publishes that map's layout to the `maps` folder of the `game-models` storage bucket;
players get it the next time they load the map. ORIGINAL restores the built-in layout (save to share it).
