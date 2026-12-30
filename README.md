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
- **Synced lyrics.** Word by word when the source has word timing, line by line otherwise. Click a line to jump to it, scroll to read ahead.
- **Romanized reading** under each line, when the source provides one.
- **Music videos stay videos.** Album uploads show the cover; music videos play inside the frame.
- **Light on the machine.** The background renders at 320 pixels wide about 20 times a second and stops when you pause.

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
| `[` `]` | Lyrics later or earlier | `F` | Full screen |

`Esc` leaves cinema first, then closes the screen.

## How it works

| File | Role |
|---|---|
| `content.js` | The screen itself: layout, lyrics, controls, song changes |
| `page.js` | Runs in the page and calls YouTube's own player |
| `background.js` | Fetches lyrics and the video thumbnail |
| `lyrics.js` | Reads LRC and YRC, reads video titles, matches songs |
| `light.js` | The WebGL background |
| `art.js` | Enlarges and sharpens small covers, once per song |
| `mini.js` | The Document Picture-in-Picture window |
| `kit.js` | Elements, icons, time |

A few choices worth knowing:

- **Song matching is strict.** Title, artist and length must agree before lyrics are shown. A wrong match is worse than none.
- **Fades are baked in.** The poster's soft edges are drawn into its canvas once instead of being masked by CSS on every frame.
- **Small covers are not stretched.** If a picture cannot fill the screen cleanly, the song uses the cover view.
- **Everything is isolated** in a shadow root, so YouTube's styles and the extension's never meet.

There is no build step and there are no dependencies. Edit a file, reload the extension.

```sh
node --test
```

## Privacy

To find lyrics, the song title and artist are sent to [LRCLIB](https://lrclib.net) and NetEase Cloud Music. Nothing else leaves the browser: no analytics, no account data, no sign-in cookies. Settings and found lyrics are kept in the browser's local storage.

## Limits

- Lyrics depend on those two sources. Covers, remixes and lesser-known songs may have none.
- NetEase's interface is not a documented public API and may stop working.
- YouTube changes its page from time to time, which can break the player button or the up-next list.

## Credits

- Lyrics from LRCLIB and NetEase Cloud Music.
- [Inter](https://rsms.me/inter/) by Rasmus Andersson, under the SIL Open Font License. See `extension/fonts/LICENSE-Inter.txt`.
- Built with the help of Claude.
- Screenshots show the extension on real videos. The artwork, video frames and lyrics in them belong to their respective owners.

This is a personal project and is not affiliated with YouTube, Google or any lyrics provider.

## License

[MIT](LICENSE)
