# Cyber Snake

Neon snake game built with Vite, React, and TypeScript. Steer with arrow keys / WASD or swipe; the camera follows the snake across a large map.

## Run

```bash
npm install
npm run dev
```

Build with `npm run build`.

## Custom assets (`public/`)

All custom art and audio belong in `public/` and are loaded as root paths (`/snake-head.png`). The game never fetches Builder.io CDN URLs.

### Sprites (in the repo)

| Path | Role |
| --- | --- |
| `/snake-head.png` | Snake / ship head |
| `/snake-body.png` | Body segment |
| `/food.png` | Collectible |

### Optional (game still starts if these are missing)

| Path | Role | Fallback |
| --- | --- | --- |
| `/bg-grid.jpg` | Tiled playfield background | Neon gradient + grid |
| `/Cyber_Serpent_EX_Main_BGM_2025-12-03T100315.mp3` | Looping background music | Silent |
| Sound effects such as `/eat.mp3`, `/die.mp3` | Hit / death audio | Not wired until uploaded |

Drop optional files into `public/` using those exact names and they will be picked up on the next reload. Missing background or music files will not crash the game.
