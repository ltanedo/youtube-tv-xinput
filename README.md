# YouTube TV (Pake) — with Xbox controller support and ad blocking

A lightweight desktop client for the **YouTube TV / leanback interface**
(`youtube.com/tv`, the same UI as Android TV and consoles) for **Windows,
macOS and Linux**, built with **Rust**, **Tauri**, and **Pake**. It uses the
operating system's web runtime — WebView2 on Windows, WKWebView on macOS,
WebKitGTK on Linux — rather than bundling a browser.

## Features

- **YouTube TV interface** — spoofs a console user agent (header, client hints
  and `navigator.*`) so YouTube serves the 10-foot leanback UI.
- **Windowed menu, fullscreen playback** — the app starts in a normal window
  with the native title bar, so it can be dragged onto any monitor and resized
  like any other app. The window goes fullscreen, on the monitor it is on, only
  when a video actually starts playing, and goes back to how the menu was when
  you leave the player (Back, search, end of a playlist): windowed by default,
  or fullscreen if you had put the menu fullscreen first. To move a playing video
  to another monitor, open the **Shield** panel (move the mouse, or
  Ctrl+Alt+B / Cmd+Option+B) and press **Go windowed**: the window stays
  windowed for that video while you drag it, then **Go fullscreen** (or the
  next video) makes it fullscreen on the monitor it is now on. **F11**
  (Windows, Linux) or **Ctrl+Cmd+F** (macOS) also toggle by hand; after those, the
  next video that starts playing goes fullscreen again. Window size and position
  are remembered across restarts.
- **Xbox / game controllers** — on Windows any XInput-compatible controller
  (Xbox One/Series, Xbox 360, or third-party pads in XInput mode) drives the UI
  natively; up to four controllers are polled and input is only injected while
  this window is in the foreground. On macOS any controller the system
  recognizes (Xbox, PlayStation, MFi — over Bluetooth or USB) is read through
  the page's Gamepad API and turned into the same key presses inside the page;
  no accessibility permission is needed. On Linux any pad the kernel exposes
  (Xbox via `xpad`/`xpadneo`, PlayStation, 8BitDo, …) is read natively through
  evdev and turned into the same key presses inside the page.
- **Integrated ad blocker** — the native `adblock-rust` blocker from
  [youtube-desktop-lite](https://github.com/ltanedo/youtube-desktop-lite):
  EasyList + uBlock Origin filters, uBO scriptlets that strip `playerAds` /
  `adPlacements` / `adSlots` from late `youtubei/v1/player|next|get_watch`
  responses, and cosmetic rules. Windows adds WebView2 request interception;
  macOS and Linux add a WebKit content rule list for known ad endpoints.
  Enabled by default.
  Press **Ctrl+Alt+B** (Windows, Linux) or **Cmd+Option+B** (macOS), or move the
  mouse and click **Shield**, for the toggle, diagnostics and filter updates.
  The same panel has a **Go windowed / Go fullscreen** button.
  See [native/README.md](native/README.md) for coverage, limitations and
  provenance.
- **Background playback** — video keeps playing when you switch to another
  app, cover the window, or minimize it. A document-start script keeps the page
  reporting `visible`, so YouTube's player never receives the pause trigger;
  on Windows, Chromium backgrounding is disabled as well.
- **Ultrawide fill** — on screens wider than 16:9 (e.g. 3440×1440), 16:9 videos
  are scaled to cover the whole screen instead of showing black bars left and
  right; the top and bottom are cropped. It applies only to landscape video that
  would otherwise be pillarboxed (Shorts, 4:3 and native 21:9 are left alone).
  Press **D** while a video plays to switch
  between Fill and Fit; the choice is kept across restarts. The browse UI stays
  16:9 — YouTube lays it out on a fixed 1280×720 grid.
- **Subtitles shortcut** — press **C** while a video plays to turn subtitles on or off. It switches the same setting as the
  on-screen CC button and turns back on the last language you used. The choice
  is applied to every video and kept across restarts; using the CC button
  updates it too.
- **Frame-by-frame stepping** — while a video plays, tap **<** or **>** (also
  **,** / **.**) to pause, then keep tapping (or hold) to step one frame back or
  forward. The paused overlay is hidden while stepping so the frame is visible,
  and subtitles stay at their normal position near the bottom.
  Play (Space / X, or Enter / A on the play button) resumes straight into
  playback without the overlay popping up; any other key brings it back.
- **Black startup / transition surfaces** — the window, WebView and page are
  black so fullscreen transitions and startup never flash white.

## Controller mapping

| Controller               | Key           | YouTube TV action        |
|--------------------------|---------------|--------------------------|
| D-pad / Left stick       | Arrow keys    | Navigate (auto-repeats)  |
| A / Start / L3           | Enter         | Select                   |
| B / Back (View) / R3     | Escape        | Back                     |
| X                        | Space         | Play / pause             |
| Y                        | `/`           | Search                   |
| LB / RB                  | `,` / `.`     | Frame backward / forward; hold to keep stepping; stays paused |
| LT / RT                  | F7 / F8       | Seek back / forward 10 seconds and play |

Bumpers use the existing frame-step behavior: the first press during playback
pauses, and subsequent presses move one frame. Holding a bumper keeps stepping
(after the same 350 ms delay and at the same rate as the D-pad). Each trigger
press seeks and resumes playback, even when paused; holding a trigger does not
repeat.
Captions and fill/fit remain available on keyboard C and D. These mappings apply
to desktop; Android remote controls are unchanged.

The mapping lives in [`native/pake_xinput.rs`](native/pake_xinput.rs)
(`MAPPINGS`, Windows) and [`native/tv-gamepad.js`](native/tv-gamepad.js)
(macOS and Linux); the two are kept identical, including debounce and
auto-repeat timing. On Linux the pad state itself comes from
[`native/pake_gamepad_linux.rs`](native/pake_gamepad_linux.rs).

## Install (Windows)

Download `YouTubeTV-<version>-Windows-x64.msi` (or `-arm64.msi`) from the
releases page, or the matching `-portable.exe` to run without installing.

## Install (Linux)

Releases carry three x64 packages built from the same sources:

| Package | For | Install |
|---------|-----|---------|
| `YouTubeTV-<version>-Linux-x64.deb` | Ubuntu 24.04+, Debian 13+, Mint, Pop!_OS | `sudo apt install ./YouTubeTV-<version>-Linux-x64.deb` |
| `YouTubeTV-<version>-Linux-x64.pkg.tar.zst` | Arch Linux and derivatives (Omarchy, CachyOS, EndeavourOS, Manjaro) | `sudo pacman -U YouTubeTV-<version>-Linux-x64.pkg.tar.zst` |
| `YouTubeTV-<version>-Linux-x64.AppImage` | Anything else (Fedora, openSUSE, …) | `chmod +x YouTubeTV-*.AppImage && ./YouTubeTV-*.AppImage` |

The `.deb` and the Arch package use the distribution's own WebKitGTK 4.1 and
GStreamer (pulled in as dependencies; on Arch install `gst-plugins-good`,
`gst-plugins-bad` and `gst-libav` for H.264/AAC playback if they are not
already there). The AppImage bundles WebKitGTK and the GStreamer plugins, so
it runs on any distribution with glibc 2.39 or newer and FUSE 2 (`libfuse2t64`
on Ubuntu, `fuse2` on Arch); without FUSE run it with
`--appimage-extract-and-run`. All three install a **YouTubeTV** desktop entry.

Linux notes:

- **Controllers** need no setup: the app reads `/dev/input` event devices
  (every desktop session grants access to the seated user). Xbox pads over USB
  use the kernel's `xpad` driver; over Bluetooth the
  [`xpadneo`](https://github.com/atar-axis/xpadneo) driver gives the best
  mapping. The page cannot see pads itself because Debian and Ubuntu build
  WebKitGTK without the Gamepad API, so the native reader is always used; on a
  WebKit that does expose the API (Arch) both sources are merged.
- **Wayland and NVIDIA**: Pake starts WebKitGTK in its "safe mode"
  (`WEBKIT_DISABLE_DMABUF_RENDERER=1` and `WEBKIT_DISABLE_COMPOSITING_MODE=1`)
  on every desktop except niri, which avoids blank or flickering windows on
  NVIDIA but renders video without GPU compositing. If playback is choppy on a
  machine where WebKitGTK apps (GNOME Web, Pake apps) otherwise work, launch
  with `PAKE_LINUX_WEBKIT_SAFE_MODE=0` to get the accelerated path back.
- **Hyprland / Omarchy**: the app is a normal GTK3 window; fullscreen playback
  uses the compositor's fullscreen state, so your window rules for
  `com.ltanedo.youtubetv` (or the `YouTubeTV` class) apply.

## Install (macOS)

An experimental **Android TV / Chromecast with Google TV port** is available
under [`android/`](android/README.md), with its own APK build and emulator tests.
It reuses the Rust blocker and shared page scripts in a native Android WebView
shell. See that guide for setup, controls, and platform limitations.

Download `YouTubeTV-<version>-macOS-Apple-Silicon.dmg` from the releases page,
open it and drag **YouTubeTV** to Applications. The build is ad-hoc signed, not
notarized: if Gatekeeper blocks the first launch, right-click the app and
choose **Open**, or allow it under **System Settings → Privacy & Security**.
Apple silicon only. Pair the controller in **System Settings → Bluetooth** (or
plug it in) and press any button once the app is open.

## Prerequisites (build from source)

1. **Node.js** 22 or newer
2. **Rust** toolchain (1.95 tested) — [rustup.rs](https://rustup.rs/)
3. Platform build tools:
   - **Windows:** Visual Studio C++ Build Tools ("Desktop development with C++")
     and the WebView2 Runtime (preinstalled on Windows 10/11)
   - **macOS:** Xcode Command Line Tools (`xcode-select --install`); builds an
     Apple-silicon app on Apple-silicon hosts
   - **Linux (Debian/Ubuntu):** `sudo apt install libwebkit2gtk-4.1-dev
     libayatana-appindicator3-dev librsvg2-dev patchelf libssl-dev libxdo-dev
     libudev-dev build-essential curl wget file`, plus `libarchive-tools` for the
     Arch package and the `gstreamer1.0-plugins-{base,good,bad}` /
     `gstreamer1.0-libav` plugins the AppImage bundles. On Arch:
     `webkit2gtk-4.1 libayatana-appindicator librsvg patchelf openssl xdotool
     base-devel libarchive`.

## Build

```sh
npm ci --ignore-scripts
npm run build
npm test
```

`npm run build` installs project-local **Pake 3.15.7**, applies the checked-in
patches ([`scripts/prepare.cjs`](scripts/prepare.cjs), anchor-checked and
idempotent), copies the blocker core, controller bridge and navigator spoof into
Pake's runtime, and produces `YouTubeTV.exe` (portable) and `YouTubeTV.msi` on
Windows, `YouTubeTV.dmg` (plus the raw `YouTubeTV-binary`) on macOS, or
`youtubetv.deb` and `youtubetv.AppImage` on Linux (Pake lowercases the Linux
names). Pass
`--targets app` on macOS to get `YouTubeTV.app` instead of the DMG; on Linux
pass `--targets deb,appimage,zst` (any subset) to pick the package formats,
where `zst` is the Arch package (`youtubetv-2.2.0beta5-1-x86_64.pkg.tar.zst`,
repacked from the .deb; needs `ar` and `bsdtar`). On Windows,
set `CARGO_TARGET_DIR` to `.build-target` before `npm test` to keep the test
build out of the Pake runtime.

Extra arguments are forwarded to the Pake CLI, e.g. `npm run build -- --debug`.

Do not build with an unpatched global Pake: the CSS injection alone contains
neither the ad blocker nor the controller bridge.

## How it works

```
scripts/build.cjs  ──►  scripts/prepare.cjs  ──►  node_modules/pake-cli/src-tauri (patched)
                                                    ├─ src/pake_adblock.rs   Windows: WebView2 request filter + scriptlets
                                                    │                        macOS: WKContentRuleList + scriptlets (native/pake_adblock_macos.rs)
                                                    │                        Linux: WebKitUserContentFilterStore + scriptlets (native/pake_adblock_linux.rs)
                                                    ├─ src/pake_xinput.rs    Windows only: XInput poll → SendInput to this window
                                                    ├─ src/pake_gamepad.rs   Linux only: gilrs/evdev poll → pake:gamepad event to the page (native/pake_gamepad_linux.rs)
                                                    ├─ pake-adblock/core     adblock-rust engine + bundled lists
                                                    ├─ pake-adblock/ui.js    Shield panel (Ctrl+Alt+B / Cmd+Option+B)
                                                    ├─ pake-tv/navigator.js  navigator.userAgent/platform spoof
                                                    ├─ pake-tv/background-play.js  visibility spoof for background playback
                                                    ├─ pake-tv/gamepad.js    Gamepad API poll → page_gamepad (Windows) or key events (macOS, Linux)
                                                    ├─ pake-tv/player.js     D / C / < > shortcuts: ultrawide fill, subtitles, frame step
                                                    └─ pake-tv/fullscreen.js windowed menu; native fullscreen only while a video plays
```

- The console user agent is the PS4 leanback shell's. WebKitGTK rejects that
  exact string (its empty `PS4/` product version fails the RFC 7231 User-Agent
  grammar check and WebKit silently keeps its default UA, which YouTube bounces
  to youtube.com), so on Linux the header and `navigator.userAgent` say
  `Sony PS4/1.0`; YouTube serves the TV app to both.
- The window starts on `about:blank`, registers the platform's request
  filtering (WebView2 `WebResourceRequested` interception on Windows, a
  compiled `WKContentRuleList` on macOS, the same rule list compiled through
  `WebKitUserContentFilterStore` on Linux) and the document-start scripts, then
  navigates to `https://www.youtube.com/tv`. Filtering is scoped to HTTPS
  YouTube origins; Google sign-in documents are never blocked.
- On macOS the controller is handled entirely in the page:
  `native/tv-gamepad.js` polls the Gamepad API every 16 ms and dispatches
  `keydown`/`keyup` `KeyboardEvent`s (with the legacy `keyCode` the leanback UI
  reads) to the focused element, using the same mapping, 80 ms debounce and
  350 ms / 110 ms auto-repeat as the Windows bridge. Nothing is injected at the
  OS level, so it needs no permissions and cannot type into other apps.
- On Linux the same in-page key synthesis runs, but the pad state comes from
  `native/pake_gamepad_linux.rs`: one thread polls every connected pad through
  [gilrs](https://gitlab.com/gilrs-project/gilrs) (evdev/udev with SDL-style
  standard mappings, hot-plug) every 16 ms, merges them into one logical pad in
  the Gamepad API's standard bit layout, and emits it to the page as a
  `pake:gamepad` Tauri event on every change plus a 100 ms heartbeat while held;
  the page drops state older than 300 ms. If the WebKit build does expose the
  Gamepad API, the page merges both sources so a pad seen twice never fires
  twice. Nothing is injected at the OS level.
- On Windows, the controller thread merges two sources every 16 ms into one logical pad
  (buttons ORed, strongest stick wins, so a press seen by both never fires
  twice): the **page's Gamepad API** (`native/tv-gamepad.js` forwards state to
  the `page_gamepad` command) and **XInput** (empty slots probed once a second).
  The page source matters because once the GameInput v2+ runtime is installed —
  many games ship it — Windows gives live controller data only to the process it
  considers focused. For YouTubeTV that is the WebView2 process owning the page
  (`msedgewebview2.exe`), so XInput, GameInput and raw HID reads in the app
  process all return neutral state while the page keeps receiving input. Page
  state older than 300 ms is ignored, so a reload can't leave a key held. Keys
  are still synthesized natively with `SendInput`, gated on YouTubeTV being in
  the foreground. D-pad and stick directions
  repeat after 350 ms at ~9 Hz; buttons fire once per press. While the app is
  in the background nothing is sent, and an input that is still held when it
  comes forward stays silent until it is released. macOS and Linux follow the
  same rule: the page only synthesizes keys while the window is focused (on
  Linux the native reader reports a neutral pad otherwise).
- Focus is handled for controller-only use: Pake's reveal is patched to bring
  the window to the foreground and move keyboard focus into the WebView2; the
  bridge re-focuses the WebView2 whenever the app gains the foreground; and a
  button press while the app is *not* foreground activates it during the
  first 45 s after launch or whenever the Windows shell (desktop, taskbar,
  Start) is in front. The D-pad and left stick never do: they navigate whatever
  is in front. It never takes focus from another app or game.
- Background playback: `native/tv-background-play.js` pins `document.hidden` /
  `visibilityState` to visible and swallows `visibilitychange` and window
  `blur` before page listeners see them. On Windows, WebView2 is additionally
  launched with `--disable-backgrounding-occluded-windows
  --disable-renderer-backgrounding --disable-background-timer-throttling
  --disable-background-media-suspend`.
- Windowed menu / fullscreen playback: `native/tv-fullscreen.js` watches the
  `WEB_PAGE_TYPE_WATCH` body class and the main video's `playing` event. A video
  starting on the watch page calls Tauri's native `setFullscreen(true)` through
  `window.__TAURI__`; leaving the watch page restores the browse UI's own state
  (read from the window when the watch page was entered, so a Shield-panel
  **Go fullscreen** or F11 on the menu is kept) after a 400 ms grace period so
  watch-to-watch transitions (autoplay next) never flash the window. The native
  state is re-read before each change, so F11 is never fought. Home-screen previews play outside the watch page and are ignored.
  Pake's `--fullscreen` launch flag is no longer used, so the window keeps its
  native title bar and tauri-plugin-window-state restores its size and position.
- Ultrawide fill: the leanback player sizes the `<video>` to the stream's aspect
  ratio inside a full-window player. `native/tv-player.js` compares that ratio
  with the window's and sets `data-pake-fill` on `<html>`; a rule in
  `inject/yttv.css`, scoped to `body.WEB_PAGE_TYPE_WATCH`, then sizes the video
  to the viewport with `object-fit: cover`.
- Subtitles: C switches the player's caption track (`setOption("captions",
  "track", …)`), not `toggleSubtitlesOn()`, which only hides the captions and
  leaves the CC button showing them as on. The on/off choice is saved and
  enforced for the first 3 s of each video (the player loads caption state
  asynchronously); after that, the player's state is adopted as the saved
  choice. Both choices live in the page's `localStorage`, stored in the app
  profile.
- Frame step: the first tap calls the player's `pauseVideo()`; each further
  tap calls `seekTo(currentTime ± 1/fps)`, with the frame rate read from the
  player's stats (`1920x1080@24`, default 30). Steps are relative, since frame
  timestamps needn't be multiples of 1/fps, and chain from the last target while
  a seek is pending. `data-pake-stepping` on `<html>` hides `ytlr-watch-default`
  (the paused overlay). Resuming from step mode keeps it set until YouTube's
  controls have auto-hidden (its `ytlr-progress-bar` stays `display: none` for
  600 ms; 8 s fallback), so the overlay never flashes up. Any other key, a
  click, pausing again or the next video shows the overlay right away; modifier
  keys (Shift for < and >) and the D / C shortcuts leave it as is. In step mode
  a CSS rule also pins captions at `bottom: 5%`; YouTube otherwise lifts them to
  `bottom: 19rem` above its (now hidden) control bar.
- Desktop LT/RT map to F7/F8, which seek 10 seconds and resume. On Windows,
  native XInput trigger state is merged with page Gamepad state before dispatch.
- Profile data (cookies, blocker cache, settings) lives in `%APPDATA%\YouTubeTV`
  on Windows, `~/Library/Application Support/YouTubeTV` on macOS and
  `~/.config/YouTubeTV` on Linux.

## Troubleshooting

- **Desktop YouTube shows instead of the TV UI** — the user agent was not
  applied. Rebuild via `npm run build` (not a global `pake`), and clear the
  profile directory above if an old profile persists.
- **Controller does nothing (Windows)** — make sure the app window has focus and the pad
  is in XInput mode (DirectInput-only pads are not supported). Check
  *Settings → Bluetooth & devices → Game controllers* in Windows. To trace the
  bridge, launch with `YTTV_XINPUT_DEBUG=1` set and read
  `%APPDATA%\YouTubeTV\xinput.log` — it records controller connect/disconnect,
  foreground changes, and every key tap sent.
- **Controller does nothing (macOS)** — the pad must be paired or plugged in
  and show up in **System Settings → Game Controllers**; press a button after
  the app is in front (the Gamepad API only exposes a pad once it has been
  used), and keep the app in the foreground.
- **Controller does nothing (Linux)** — check that the kernel sees the pad
  (`ls /dev/input/by-id/ | grep -i -E 'joystick|gamepad'`, or `evtest`), and
  start the app from a terminal: a `[YouTubeTV] Controller support unavailable`
  line means the input subsystem could not be opened (udev / `/dev/input`
  permissions). Bluetooth Xbox pads work best with the `xpadneo` driver.
- **Blank or flickering window, or choppy video (Linux)** — see the Wayland and
  NVIDIA note under *Install (Linux)*: Pake's WebKit safe mode is on by default;
  `PAKE_LINUX_WEBKIT_SAFE_MODE=0` turns the accelerated renderer back on,
  `PAKE_LINUX_WEBKIT_SAFE_MODE=1` forces safe mode on niri.
- **AppImage does not start (Linux)** — install FUSE 2 (`libfuse2t64` /
  `fuse2`) or run `./YouTubeTV-*.AppImage --appimage-extract-and-run`.
- **Ads still appear** — open the Shield panel, confirm "Blocking is on" (on
  Windows the counters also increase; WebKit does not expose per-rule counts),
  then try **Update filters** and restart. Server-side stitched ads are not
  guaranteed to be removed.
- **"YouTubeTV can't be opened" on macOS** — the app is ad-hoc signed, not
  notarized. Right-click it and choose **Open**, or allow it under
  **System Settings → Privacy & Security**.

## License

The wrapper customizations are MIT-licensed. Pake, the Rust blocker, filter
lists and scriptlet resources retain their own licenses; see
[third-party notices](native/THIRD-PARTY-NOTICES.md).

Icon: https://www.flaticon.com/free-icons/youtube
