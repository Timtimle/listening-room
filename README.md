# Listening Room

A now-playing screen for regular YouTube. Press one key on any video and the page becomes a quiet place to listen: the artwork, the song, and lyrics that move with the music.

![Poster view with synced lyrics and romanized reading](docs/poster.jpg)

It works on youtube.com, not only YouTube Music. YouTube keeps doing the playing, so playlists, autoplay and your account behave as usual.

## Views

| Cinema, album upload | Cinema, music video |
|---|---|
| ![Cinema mode with a lyric caption](docs/cinema.jpg) | ![Cinema mode playing a music video, controls showing](docs/music-video.jpg) |

- **Poster.** The artwork fills the height of the screen and melts into the background, lyrics alongside.
- **Cover.** A square cover with the controls under it. Songs whose picture is too small for Poster use this view.
- **Cinema.** Full screen. The title appears like a film's, lyrics sit like subtitles, and the controls fade until you move the mouse.
- **Mini player.** A small window that stays on top of your other work, with the current line and playback buttons.

## What it does

- **Backgrounds from the artwork.** Colours are taken from the video's own picture and move slowly, like light in a dark room. No picture comes from anywhere else.
- **Follows the music, if you want it to.** Five effects driven by the real sound of the song, with a strength slider and an off switch. See below.
- **Synced lyrics.** Word by word when the source has word timing, line by line otherwise. Click a line to jump to it, scroll to read ahead.
- **YouTube's captions as a second source.** Used when no matching lyrics exist. If the words are wrong, `S` moves to the next source and the choice is remembered for that video.
- **Romanized reading** under each line, joined into words, when the source provides one.
- **Music videos stay videos.** Album uploads show the cover; music videos play inside the frame, with baked-in black bars cut away.
- **Light on the machine.** The background is drawn at 320 pixels wide and stops when you pause. With another window in front, such as a game, the effects and the light stand still and only lyrics and video go on.

## Music effects

Open the panel with the waveform button or `E`. `B` switches everything on or off, `1` to `5` pick an effect directly. Your choice is remembered.

| | Effect | What you see |
|---|---|---|
| `1` | Heartbeat | The picture beats with the drum and settles like a spring |
| `2` | Ripple | A ring runs out from the picture on every beat and bends the light it passes |
| `3` | Liquid | The background flows: slow swells for the bass, folds for the middle |
| `4` | Spectrum | Fine rays around the cover, or along the progress line in poster view |
| `5` | Particles | Dust in three sizes, each listening to one part of the music |

Sensitivity adjusts itself, so a quiet piano moves the picture as much as a loud band. Colours come from the artwork. Effects stay off when the system asks for reduced motion.

## Install

Needs Chrome 119 or later, or another recent Chromium browser.

1. Download this repository (**Code > Download ZIP**) and unzip it somewhere permanent.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the `extension` folder.
4. Open a video on YouTube and press `Alt+M`, or use the note button in the player.

To update, replace the folder and press the reload button on the extension's card.

## Shortcuts

| Key | Action | Key | Action |
|---|---|---|---|
| `Alt+M` | Open or close | `C` | Cinema |
| `Space` | Play or pause | `I` | Mini player |
| `←` `→` | Seek 5 seconds | `V` | Cover or poster |
| `↑` `↓` | Volume | `L` | Lyrics |
| `N` `P` | Next, previous | `Q` | Up next |
| `R` | Repeat this song | `T` | Romanized reading |
| `[` `]` | Lyrics later or earlier | `S` | Next lyrics source |
| `F` | Full screen | `E` | Music effects panel |
| `B` | Effects on or off | `1` … `5` | Pick an effect |

`Esc` leaves cinema first, then closes the screen.

## How it works

| File | Role |
|---|---|
| `content.js` | The screen itself: layout, lyrics, controls, song changes |
| `page.js` | Runs in the page: calls YouTube's own player and reads its captions |
| `background.js` | Fetches lyrics and the video thumbnail |
| `lyrics.js` | Reads LRC and YRC, reads video titles, matches songs |
| `romaji.js` | Joins romanized syllables into words |
| `light.js` | The WebGL background |
| `pulse.js` | Listens: levels, spectrum, kicks, notes and tempo |
| `fx.js` | Draws the spectrum and particles, and the spring behind the heartbeat |
| `art.js` | Enlarges and sharpens small covers, once per song |
| `mini.js` | The Document Picture-in-Picture window |
| `kit.js` | Elements, icons, time |

A few choices worth knowing:

- **Song matching is strict.** Title, artist and length must agree. A version by another artist only counts when it is in the language of the song, which stops foreign covers from slipping in.
- **The sound is a copy.** `captureStream()` gives the analyser its own copy of the audio, so what you hear never passes through the extension and no extra permission is needed.
- **Fades are baked in.** The poster's soft edges are drawn into its canvas once instead of being masked by CSS on every frame.
- **Small covers are not stretched.** If a picture cannot fill the screen cleanly, the song uses the cover view.
- **Everything is isolated** in a shadow root, so YouTube's styles and the extension's never meet.

There is no build step and there are no dependencies. Edit a file, reload the extension.

```sh
node --test
```

## Privacy

To find lyrics, the song title and artist are sent to [LRCLIB](https://lrclib.net) and NetEase Cloud Music. Nothing else leaves the browser: no analytics, no account data, no sign-in cookies. The music effects read the sound live inside the tab; nothing is recorded, saved or sent. Settings and found lyrics are kept in the browser's local storage.

## Limits

- Lyrics depend on those two sources and on the video's captions. Some songs have neither, and automatic captions often mishear singing.
- Joining romaji into words is a best guess. When a line does not fit, the syllables stay as they came.
- NetEase's interface is not a documented public API and may stop working.
- A video whose sound the browser will not share cannot drive the effects. The panel says so and the light moves on its own.
- YouTube changes its page from time to time, which can break the player button or the up-next list.

## Credits

- Lyrics from LRCLIB and NetEase Cloud Music.
- [Inter](https://rsms.me/inter/) by Rasmus Andersson, under the SIL Open Font License. See `extension/fonts/LICENSE-Inter.txt`.
- Built with the help of Claude.
- Screenshots show the extension on real videos. The artwork, video frames and lyrics in them belong to their respective owners.

This is a personal project and is not affiliated with YouTube, Google or any lyrics provider.

## License

[MIT](LICENSE)
