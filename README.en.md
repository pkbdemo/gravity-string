# Gravity String 引力弦

[繁體中文](README.md)

[![Gravity String: a comet hooks an ice planet with a golden string, with a ringed planet and a black hole ahead](assets/og.jpg)](https://pkbdemo.github.io/gravity-string/)

Hold to hook a star. Let go to fly.

You are a comet on a lap through the 28 lunar mansions of traditional Chinese astronomy. It runs in the browser on computers, phones and tablets, with nothing to install and no account.

**[Play now](https://pkbdemo.github.io/gravity-string/)**

![Gameplay from the five regions](docs/play.webp)

## How to play

There is one action: hold and release.

| | Hook and release | Pause | Restart | Mute |
| --- | --- | --- | --- | --- |
| Keyboard | Space, Enter or arrow keys | P or Esc | R | M |
| Mouse or touch | Hold anywhere | Top right | Pause menu | Settings |
| Gamepad | Any face or shoulder button | Menu button | Pause menu | |

- The star with the ring is the one you will hook. You leave along the tangent, and longer swings leave faster.
- Flying close to planets scores points. Hooks and grazes in a row raise the multiplier, up to ×9.
- Stardust and near misses fill your shield. Hit something with a full shield and it goes supernova, making you invincible for five seconds.
- The eclipse is always behind you. The strings on both sides catch you once each per mansion.

## The chart

A lap has 29 stops: the 28 mansions and the Purple Forbidden Enclosure at the centre. Every mansion is drawn from real star positions, and so is the background sky.

| | |
| --- | --- |
| ![Azure Dragon](docs/qinglong.jpg) Azure Dragon, east: learn to swing | ![Black Tortoise](docs/xuanwu.jpg) Black Tortoise, north: black holes bend your path, and you can hook them |
| ![White Tiger](docs/baihu.jpg) White Tiger, west: cracked planets shatter after you hook them | ![Vermilion Bird](docs/zhuque.jpg) Vermilion Bird, south: fire strings pulse on a beat |

After the centre the chart unrolls again with more obstacles and a faster eclipse.

## Modes

- **Fly**: a new chart every time. You can start from any region you have reached.
- **Today’s chart**: one a day, the same for everyone. Your best flight of the day flies with you.
- **Drift**: no crashing, for looking around.
- **Challenge**: “Share” on the results screen makes a link that holds every press of your flight. Friends race your shadow on the same chart. Their browser re-simulates the flight to work out your score, so editing the link cannot fake one.

There are ten comets to unlock, named after the comet drawings on the Mawangdui silk manuscripts. Settings let you slow the game down, reduce flashing and shaking, and change the graphics quality. The interface is in Traditional Chinese and English.

Your records stay in your browser. There is no server, no tracking and no advertising.

## Under the hood

- Plain HTML, CSS, JavaScript modules and WebGL2. No frameworks, no packages, no build step.
- Physics runs at a fixed 120 steps per second with its own trigonometry. A recorded flight gives bit-for-bit the same result in Chromium, Firefox and WebKit.
- The browser performs the score live. Instruments join as the multiplier rises, and sound effects follow the current chord. You can hear it on its own on the [listening page](https://pkbdemo.github.io/gravity-string/tools/listen.html) (in Chinese).
- Difficulty was tuned by flying bots with five levels of precision (`tools/playtest.mjs`).

```
src/core     simulation, chart generation, replays, bots (no graphics, runs in Node)
src/render   WebGL2 drawing
src/audio    sample playback, score, effects
src/ui       interface, dial, share card
tools        asset and measurement tools
tests        tests
```

### Run it locally

You need Node 20 or later.

```
npm start    # http://localhost:4173
npm test
```

### Rebuild the assets

The finished files are in `assets`, so you normally don’t need this. Each script explains its arguments at the top.

- `tools/blender/planets.py`, `nebula.py` and `rocks.py` render the planets, nebulae and asteroids with Blender 4.5.
- `tools/build_textures.py`, `build_audio.py`, `build_sky.py`, `build_fonts.py` and `build_icons.py` pack them for the game.
- Run `build_fonts.py` again after changing any text, because the fonts only contain the characters in use.
- Run `node tools/record_demos.mjs` again after changing `src/core`, to refresh the flights behind the title screen.

## Licence

Code is under the [MIT licence](LICENSE). Third-party material is CC0, OFL or MIT and is listed in [CREDITS.md](CREDITS.md).
