# Changelog

## 2.2.0 (2026-12-30)

- Music effects panel: an on/off switch, five effects (Heartbeat, Ripple, Liquid, Spectrum, Particles) and a strength slider. All of it is remembered. `E` opens the panel, `1` to `5` pick an effect, `B` turns it off.
- The ribbons of light along the bottom are gone.
- New listener: finds kicks, notes and tempo, and adjusts to quiet and loud music by itself.
- Fixed: arrow keys on a focused slider also moved the song.

## 2.1.0 (2026-12-30)

- Ribbons of light that move with the music. `B` turns them off.
- YouTube's own captions are used when no matching lyrics exist. `S` switches between sources.
- Up next redrawn: the next song large, the rest as a quiet list with lengths.
- Another window in front, such as a game, now brings the work down to a minimum.
- Fixed: lyrics of a foreign-language cover could be shown for the original song.
- Fixed: romanized lines are joined into words instead of single syllables.
- Fixed: black bars and hard edges around 4:3 music videos.
- Fixed: cinema captions no longer sit on top of lettering in the cover.
- Fixed: a faint box behind long titles.
- Fixed: a timer that kept running after a song without lyrics.

## 2.0.0 (2026-12-30)

- Cinema mode: full screen, a title card for each song, and lyrics set like subtitles.
- Mini player: a small always-on-top window with the cover, the current line and playback buttons.
- Romanized reading under each line when the lyrics source provides one.
- Sharper artwork: covers are enlarged once per song with bicubic resampling and contrast-adaptive sharpening, and never stretched further than their resolution allows.
- Much lighter: edge fades are drawn into the picture instead of masked on every frame, the background renders at low resolution, and everything rests while playback is paused.

## 1.1.0 (2026-12-30)

- Poster view, where the artwork fills the height of the screen and melts into the background.
- Flowing WebGL background built from the cover's own colours.
- The video travels into place when the screen opens.
- Interface in English.

## 1.0.0 (2026-12-30)

- First version: cover view, synced lyrics, up next, keyboard shortcuts.
