// Keyboard and mouse. One job: turn keys and clicks into game intent.
//
// Keys: arrows or WASD to drive, Enter/Space to start, R to restart, M to mute.
// Mouse: click the on-screen buttons. Every press also unlocks the sound.

/** A fresh input state. `canvas` is the element clicks are read from. */
export function makeInput(canvas) {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    clicked: null,
    mouse: { x: 0, y: 0 },
    pressed: new Set(),
  };
  const keyMap = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    const dir = keyMap[event.code];
    if (dir) input[dir] = true;
    if (!event.repeat) input.pressed.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    const dir = keyMap[event.code];
    if (dir) input[dir] = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    input.clicked = { x: input.mouse.x, y: input.mouse.y };
  });
  window.addEventListener('blur', () => {
    input.up = false;
    input.down = false;
    input.left = false;
    input.right = false;
  });
  return input;
}

/** Driving intent for this frame: throttle, brake, steer each in range. */
export function driveInput(input) {
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  return {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer,
  };
}

/** Was this key pressed since the last frame? Consumes the press. */
export function wasPressed(input, code) {
  if (!input.pressed.has(code)) return false;
  input.pressed.delete(code);
  return true;
}

/** Was the canvas clicked since the last frame? Consumes the click. */
export function takeClick(input) {
  const click = input.clicked;
  input.clicked = null;
  return click;
}

/** Is a point inside a button rect? Used for menu buttons. */
export function insideButton(point, rect) {
  if (!point) return false;
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

/** Clear one-frame presses at the end of a frame. */
export function endFrameInput(input) {
  input.pressed.clear();
}
