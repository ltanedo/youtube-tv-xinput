// Unit tests for native/tv-gamepad.js: runs the initialization script in a
// minimal fake page (no browser needed) and drives its 16 ms poll by hand.
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../native/tv-gamepad.js'), 'utf8');

// gamepadApi: whether navigator.getGamepads exists (Debian/Ubuntu WebKitGTK has none).
function page(host, gamepadApi = host !== 'linux') {
  const events = [];   // KeyboardEvents dispatched into the page
  const custom = [];   // pake:* events dispatched on window
  const invoked = [];  // native bridge calls (Windows)
  let nativeListener = null; // pake:gamepad Tauri event listener (Linux)
  const pads = [];
  let now = 0;
  let poll;
  class Event { constructor(type) { this.type = type; } }
  class KeyboardEvent extends Event {
    constructor(type, init) { super(type); Object.assign(this, init); this.isTrusted = false; }
  }
  const body = { dispatchEvent: (event) => { events.push(event); return true; } };
  const document = { activeElement: null, body };
  const window = {
    __pakeHost: host,
    dispatchEvent: (event) => { custom.push(event.type); return true; },
    addEventListener() {},
  };
  window.top = window;
  if (host === 'windows') {
    window.__TAURI__ = { core: { invoke: (command, args) => { invoked.push({ command, ...args }); return Promise.resolve(); } } };
  }
  if (host === 'linux') {
    window.__TAURI__ = { event: { listen: (name, callback) => { if (name === 'pake:gamepad') nativeListener = callback; return Promise.resolve(() => {}); } } };
  }
  const context = vm.createContext({
    window, Event, KeyboardEvent,
    navigator: gamepadApi ? { getGamepads: () => pads } : {},
    document,
    performance: { now: () => now },
    setInterval: (fn) => { poll = fn; return 1; },
  });
  vm.runInContext(source, context);
  assert.ok(poll, 'script must start polling');
  const pad = (pressed = [], axes = [0, 0]) => ({
    connected: true, mapping: 'standard', axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })),
  });
  return {
    events, custom, invoked, document, window,
    set: (...p) => { pads.length = 0; pads.push(...p); },
    pad,
    // Advance time and poll once (16 ms, like the real interval).
    tick: (ms = 16) => { now += ms; poll(); },
    taps: () => events.filter((e) => e.type === 'keydown').map((e) => e.code),
    // State from the native bridge (Linux): standard-mapping bits, left stick with +y up.
    native: (buttons, x = 0, y = 0) => nativeListener({ payload: { buttons, x, y } }),
    nativeEvent: (event) => nativeListener(event),
    hasNativeListener: () => nativeListener !== null,
  };
}

// --- macOS: keys are synthesized in the page ---
{
  const p = page('macos');
  p.set(p.pad([0]));                      // A
  p.tick();
  assert.deepEqual(p.events.map((e) => [e.type, e.code, e.key, e.keyCode, e.which, e.bubbles]),
    [['keydown', 'Enter', 'Enter', 13, 13, true], ['keyup', 'Enter', 'Enter', 13, 13, true]]);
  for (let i = 0; i < 60; i++) p.tick();  // held ~1 s: a non-repeating button fires once
  assert.deepEqual(p.taps(), ['Enter']);
  assert.equal(p.invoked.length, 0, 'no native bridge calls on macOS');
}
{
  // Every mapped button, same as pake_xinput.rs MAPPINGS.
  const expected = { 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight', 0: 'Enter', 1: 'Escape',
    2: 'Space', 3: 'Slash', 9: 'Enter', 8: 'Escape', 4: 'Comma', 5: 'Period', 6: 'F7', 7: 'F8', 10: 'Enter', 11: 'Escape' };
  for (const [button, code] of Object.entries(expected)) {
    const p = page('macos');
    p.set(p.pad([+button]));
    p.tick();
    assert.deepEqual(p.taps(), [code], `button ${button}`);
  }
  const keys = { Space: ' ', Slash: '/', Escape: 'Escape', Period: '.' };
  for (const [code, key] of Object.entries(keys)) {
    const p = page('macos');
    p.set(p.pad([{ Space: 2, Slash: 3, Escape: 1, Period: 5 }[code]]));
    p.tick();
    assert.equal(p.events[0].key, key);
  }
}
{
  // Triggers: non-repeating seek keys; guide button ignored.
  const p = page('macos');
  p.set(p.pad([6, 7, 16]));
  p.tick();
  assert.deepEqual(p.custom, []);
  assert.deepEqual(p.taps(), ['F7', 'F8']);
  p.tick();                               // held: no re-fire
  assert.deepEqual(p.taps(), ['F7', 'F8']);
  p.set(p.pad([])); p.tick(100);
  p.set(p.pad([6, 7])); p.tick();
  assert.deepEqual(p.taps(), ['F7', 'F8', 'F7', 'F8']);
}
{
  // Bumpers auto-repeat while held (frame stepping continues); triggers do not.
  const p = page('macos');
  p.set(p.pad([4, 6]));
  p.tick();                               // t=16: press
  assert.deepEqual(p.taps(), ['Comma', 'F7']);
  for (let i = 0; i < 70; i++) p.tick();  // held ~1.1 s
  const commas = p.taps().filter((c) => c === 'Comma').length;
  assert.ok(commas >= 7 && commas <= 9, `bumper keeps stepping while held (${commas} taps)`);
  assert.equal(p.taps().filter((c) => c === 'F7').length, 1, 'trigger fires once');
  p.set(p.pad([])); p.tick();
  const released = p.taps().length;
  for (let i = 0; i < 30; i++) p.tick();
  assert.equal(p.taps().length, released, 'nothing fires after release');
}
{
  // D-pad auto-repeat: 350 ms delay, then every ~110 ms.
  const p = page('macos');
  p.set(p.pad([12]));
  p.tick();                               // t=16: press
  assert.equal(p.taps().length, 1);
  while (p.events.length / 2 < 2) p.tick();
  const t2 = p.events.length;             // first repeat
  const ticksToFirstRepeat = t2;          // 2 events per tap
  // first repeat lands once 350 ms have elapsed since the press at t=16
  assert.ok(ticksToFirstRepeat === 4, `first repeat after delay (${t2} events)`);
  let count = 0;
  for (let i = 0; i < 70; i++) p.tick();  // ~1.1 s more
  count = p.taps().length;
  assert.ok(count >= 11 && count <= 13, `about 9 Hz repeat (${count} taps)`);
  assert.ok(p.taps().every((c) => c === 'ArrowUp'));
  p.set(p.pad([]));
  p.tick();
  const released = p.taps().length;
  for (let i = 0; i < 30; i++) p.tick();
  assert.equal(p.taps().length, released, 'nothing fires after release');
}
{
  // Debounce: a re-press within 80 ms is ignored, a later one fires again.
  const p = page('macos');
  p.set(p.pad([0])); p.tick();
  p.set(p.pad([])); p.tick();
  p.set(p.pad([0])); p.tick();            // 32 ms after the first press
  assert.deepEqual(p.taps(), ['Enter']);
  p.set(p.pad([])); p.tick();
  p.set(p.pad([0])); p.tick(100);
  assert.deepEqual(p.taps(), ['Enter', 'Enter']);
}
{
  // Left stick: Gamepad API y is +down; threshold 0.5; strongest pad wins.
  const p = page('macos');
  p.set(p.pad([], [0.8, 0])); p.tick();
  p.set(p.pad([], [-0.8, 0])); p.tick(100);
  p.set(p.pad([], [0, -0.9])); p.tick(100);
  p.set(p.pad([], [0, 0.9])); p.tick(100);
  p.set(p.pad([], [0.3, 0.3])); p.tick(100);  // inside dead zone
  assert.deepEqual(p.taps(), ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']);
  p.set(p.pad([], [0.2, 0]), p.pad([], [-0.7, 0])); p.tick(100);
  assert.equal(p.taps().at(-1), 'ArrowLeft');
}
{
  // A pad that is disconnected or not standard-mapped is ignored.
  const p = page('macos');
  p.set({ ...p.pad([0]), connected: false }, { ...p.pad([0]), mapping: '' }, null);
  p.tick();
  assert.deepEqual(p.taps(), []);
}
{
  // Keys go to the focused element when there is one, and fall back to <body>.
  const p = page('macos');
  const focused = [];
  p.document.activeElement = { dispatchEvent: (e) => { focused.push(e.code); return true; } };
  p.set(p.pad([0]));
  p.tick();
  assert.deepEqual(focused, ['Enter', 'Enter']);
  assert.deepEqual(p.events, []);
}
{
  // Background (macOS): a pad used while another app is in front does nothing here.
  const p = page('macos');
  let focused = false;
  p.window.__pakeHasFocus = () => focused;
  p.set(p.pad([13]));                     // D-pad down, held in the other app
  for (let i = 0; i < 70; i++) p.tick();  // ~1.1 s: no press, no auto-repeat
  p.set(p.pad([0, 12], [0.9, 0]));        // A, D-pad up, stick right
  for (let i = 0; i < 30; i++) p.tick();
  assert.deepEqual(p.taps(), [], 'nothing is dispatched in the background');
  // The app comes forward with the inputs still down: they stay silent until released.
  focused = true;
  for (let i = 0; i < 70; i++) p.tick();
  assert.deepEqual(p.taps(), [], 'inputs held from the background never fire or repeat');
  p.set(p.pad([0, 12, 14], [0.9, 0]));    // D-pad left, pressed now that the app is in front
  p.tick();
  assert.deepEqual(p.taps(), ['ArrowLeft']);
  p.set(p.pad([])); p.tick();
  p.set(p.pad([12])); p.tick(100);        // released and pressed again: back to normal
  assert.deepEqual(p.taps(), ['ArrowLeft', 'ArrowUp']);
  // Back to the background while held: auto-repeat stops at once.
  focused = false;
  for (let i = 0; i < 70; i++) p.tick();
  assert.deepEqual(p.taps(), ['ArrowLeft', 'ArrowUp']);
}
{
  // Released in the background, pressed after focus returns: fires normally.
  const p = page('macos');
  let focused = false;
  p.window.__pakeHasFocus = () => focused;
  p.set(p.pad([15])); p.tick();
  p.set(p.pad([])); p.tick();
  focused = true;
  p.set(p.pad([15])); p.tick(100);
  assert.deepEqual(p.taps(), ['ArrowRight']);
}
{
  // The focus gate is macOS-only: Linux is gated natively (the window can be
  // active while the page is not focused), so a blurred page keeps working there.
  const p = page('linux');
  p.window.__pakeHasFocus = () => false;
  p.native(1 << 13); p.tick();
  assert.deepEqual(p.taps(), ['ArrowDown']);
}

// --- Windows: state is forwarded to the native bridge ---
{
  const p = page('windows');
  p.tick();                               // the first poll reports the (neutral) state once
  assert.deepEqual(p.invoked, [{ command: 'page_gamepad', buttons: 0, x: 0, y: 0 }]);
  for (let i = 0; i < 20; i++) p.tick();
  assert.equal(p.invoked.length, 1, 'idle state is not repeated');
  p.set(p.pad([0, 12], [0.25, 0.75]));
  p.tick();
  assert.deepEqual(p.invoked.at(-1), { command: 'page_gamepad', buttons: (1 << 0) | (1 << 12), x: 0.25, y: -0.75 });
  assert.equal(p.events.length, 0, 'no in-page keys on Windows');
  for (let i = 0; i < 6; i++) p.tick();   // held 96 ms more: no heartbeat yet
  assert.equal(p.invoked.length, 2);
  p.tick();                               // >100 ms since last send: heartbeat
  assert.equal(p.invoked.length, 3);
  p.set(p.pad([7]));                      // RT: native key path only, no duplicate page action
  p.tick();
  assert.deepEqual(p.custom, []);
  assert.equal(p.invoked.at(-1).buttons, 1 << 7);
  p.set(p.pad([]));
  p.tick();
  assert.deepEqual(p.invoked.at(-1), { command: 'page_gamepad', buttons: 0, x: 0, y: 0 });
  for (let i = 0; i < 20; i++) p.tick();
  assert.equal(p.invoked.length, 5, 'no heartbeat while idle');
}

// --- Linux: state arrives from the native bridge as a Tauri event; keys are synthesized in the page ---
{
  const p = page('linux');
  assert.ok(p.hasNativeListener(), 'listens for pake:gamepad');
  p.tick();                               // no Gamepad API and nothing received: nothing fires, no crash
  assert.deepEqual(p.taps(), []);
  p.native(1 << 0);                       // A
  p.tick();
  assert.deepEqual(p.events.map((e) => [e.type, e.code, e.keyCode]), [['keydown', 'Enter', 13], ['keyup', 'Enter', 13]]);
  assert.equal(p.invoked.length, 0, 'no page_gamepad calls on Linux');
  // Held: the bridge re-sends every ~100 ms; a non-repeating button still fires once.
  for (let i = 0; i < 60; i++) { if (i % 6 === 5) p.native(1 << 0); p.tick(); }
  assert.deepEqual(p.taps(), ['Enter']);
  p.native(0); p.tick();
  p.native(1 << 0); p.tick(100);          // released and pressed again
  assert.deepEqual(p.taps(), ['Enter', 'Enter']);
}
{
  // D-pad auto-repeat runs off the heartbeat; without it the state goes stale after 300 ms.
  const p = page('linux');
  p.native(1 << 12);
  for (let i = 0; i < 70; i++) { if (i % 6 === 5) p.native(1 << 12); p.tick(); }  // ~1.1 s
  const held = p.taps().length;
  assert.ok(held >= 7 && held <= 9, `repeats while the bridge keeps re-sending (${held} taps)`);
  assert.ok(p.taps().every((c) => c === 'ArrowUp'));
  for (let i = 0; i < 40; i++) p.tick();  // bridge silent: fresh for 300 ms more, then dropped
  const stale = p.taps().length;
  assert.ok(stale - held <= 3, `stops once the state is stale (${stale - held} extra taps)`);
  for (let i = 0; i < 30; i++) p.tick();
  assert.equal(p.taps().length, stale, 'nothing fires while stale');
  // Left stick: native sends +y up, no inversion.
  p.native(0, 0.9, 0); p.tick();
  p.native(0, 0, 0.9); p.tick(100);
  p.native(0, 0, -0.9); p.tick(100);
  p.native(0, 0.2, 0.2); p.tick(100);     // dead zone
  assert.deepEqual(p.taps().slice(stale), ['ArrowRight', 'ArrowUp', 'ArrowDown']);
}
{
  // A WebKit built with the Gamepad API sees the same pad: both sources merge, nothing fires twice.
  const p = page('linux', true);
  p.set(p.pad([0], [0.2, 0]));
  p.native((1 << 0) | (1 << 12), 0.8, 0);
  p.tick();
  assert.deepEqual(p.taps(), ['ArrowUp', 'Enter', 'ArrowRight']);
}
{
  // Malformed or missing payloads are ignored.
  const p = page('linux');
  p.nativeEvent({}); p.tick();
  p.nativeEvent({ payload: null }); p.tick();
  p.nativeEvent({ payload: { buttons: 'x', x: 'y', y: NaN } }); p.tick();
  assert.deepEqual(p.taps(), []);
  p.native(1 << 1); p.tick();
  assert.deepEqual(p.taps(), ['Escape']);
}

console.log('tv-gamepad.js: all tests passed');
