# ANVIL & ALTAR // POCKET-01

An installable, offline-first **2-Bit Cartridge Console PWA** built in the industrial design language of Anvil & Altar (`AETHER-01`, `FOLIO-01`, `AA-2400`).

## Features
- **2-Bit Monochrome Display Engine (`240×160`):** Strict 4-shade monochrome pixel pipeline (`0: Lightest`, `1: Light`, `2: Dark`, `3: Darkest`) with custom bitmap pixel fonts and zero anti-aliased system fonts.
- **20×20×5 Hardware Customization Matrix (`SYS → HARDWARE`):** Mix and match 20 matte/textured chassis themes (including translucent PCB shells, brushed titanium, walnut woodgrain, and carbon weave), 20 4-shade palettes, and 5 physical display shaders (*Dot-Matrix LCD*, *Matte E-Ink*, *Pocket OLED*, *Micro-CRT*, *Clean TFT*).
- **Cold-Boot Sequence & Procedural Web Audio Engine:** 2.2s cold-boot animation with harmonic 2-note square-wave chime, mechanical button/switch/cartridge foley, toggleable subtle LCD hum, and 8-bit chiptune BGM.
- **Cartridge Slide-In Ritual & Modular `CartridgeAPI` SDK:** Tap the top cartridge lip to open the skeuomorphic Cartridge Case Drawer featuring **`AA-001: RELIC KEEPER`** (playable 2-Bit Match-3 RPG, forgeable gear, and 12-collectible *Curator's Room* diorama) plus dev cartridges **`AA-002: ECHO-01`** and **`AA-003: CRYPT-01`**.
- **Offline-First Saves & PWA:** IndexedDB auto-saves, `navigator.storage.persist()`, and checksummed `.sav` file export/reload.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
npm start
```
