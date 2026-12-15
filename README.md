# TITAN SURVIVAL

A single-player voxel survival game built with Three.js and Vite. Every model, texture, sound and piece of music is generated procedurally at runtime, so there are no external asset files.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5173 in Chrome or Edge. Click the game view to capture the mouse.

For a production build: `npm run build`, then `npm run preview`.

## Controls

| Key | Action |
|---|---|
| WASD / Mouse | Move / look |
| Space | Jump · hold while grappling to reel in |
| Shift | Sprint · gas burst while grappling |
| F | Fire / release the grapple hook |
| Left click | Attack · use the held item (eat, throw) |
| Right click | Block with a shield · release the hook |
| E | Interact · gather (hold) |
| 1–8 | Hotbar (press again to go back to your weapon) |
| I / C / M / Tab | Inventory / Crafting / Map / Character |
| B | Build mode (R rotate, X dismantle, wheel or 1–0 to select) |
| V | First / third person |
| Esc | Pause / close menus |

## How to play

- **Kill Colossals** by striking the glowing nape behind the head. Grapple onto them and dive in: speed adds damage. Hitting the ankles enough makes them kneel. Armored Colossals have a nape plate that you break with hits or a Shatter Lance.
- **Survive**: watch hunger and thirst. You can drink from lakes, rivers and wells, cook meat and smelt ore at a campfire or Haven's forge, and craft tools, weapons, armour, medicine and rig upgrades.
- **Build** walls, doors, towers, barricades, traps, chests, workbenches, campfires and shelters. Sleeping in a shelter skips the night and sets your respawn point.
- **Campaign**: six missions take you from Haven out to the Ancient Colossal in the Maw.

## Project structure

```
index.html            entry page
src/main.js           main menu, world selection, settings, credits, loading
src/style.css         dark military UI theme
src/core/             Game loop, input, settings, events, interactions, utilities
src/world/            terrain generation, voxel terrain mesh, structures and locations,
                      vegetation/resources, water, sky and day/night, weather, collision
src/player/           player controller, character model, grapple (Vector Rig), camera
src/creatures/        Colossal types, AI and animation, spawning, wildlife
src/combat/           melee, throwables, explosions, particle effects
src/survival/         hunger, thirst, health regeneration
src/inventory/        item database, inventory and equipment, world pickups
src/crafting/         recipes and crafting logic
src/building/         base building system
src/missions/         campaign missions and lore notes
src/progression/      XP, levels, perks, achievements
src/audio/            procedural WebAudio engine (SFX, ambience, music)
src/save/             localStorage save slots
src/ui/               HUD, panels, map, icons, settings view
```

## Performance

Settings has Low, Medium and High presets, plus render resolution, shadows, view distance, effects, grass and the Colossal count. On first launch, integrated GPUs (for example Intel UHD 620) get Medium with 70% resolution. If the frame rate drops below 30, switch to Low.
