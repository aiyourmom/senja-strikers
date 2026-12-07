// Keyboard and mouse input for Senja Strikers.
// Tracks held keys, edge-triggered presses (cleared once per frame) and the
// mouse position, so the game loop can ask "is left held?" or "was Space
// just pressed?" without touching DOM events itself.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouse: { x: canvas.width / 2, y: canvas.height / 2, down: false, downAt: 0 },
    mouseMovedAt: 0,
    // True on the frame a quick click ended (under 0.22 s): a pass, not a shot.
    quickClick: false,
    // True while the pointer button is held for a charged shot.
    shotCharging: false,
    shotCharge: 0,
  };

  const KEY_ALIASES = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    KeyW: 'up',
    KeyS: 'down',
    KeyA: 'left',
    KeyD: 'right',
    ShiftLeft: 'sprint',
    ShiftRight: 'sprint',
    Space: 'pass',
    KeyK: 'shoot',
    Enter: 'start',
    KeyR: 'restart',
  };

  function onKeyDown(event) {
    const action = KEY_ALIASES[event.code];
    if (!action) return;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) input.pressed.add(action);
    input.keys.add(action);
  }

  function onKeyUp(event) {
    const action = KEY_ALIASES[event.code];
    if (!action) return;
    input.keys.delete(action);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.mouseMovedAt = performance.now();
  }

  function onMouseDown(event) {
    if (event.button !== 0) return;
    onMouseMove(event);
    input.mouse.down = true;
    input.mouse.downAt = performance.now();
    input.shotCharging = true;
    input.shotCharge = 0;
  }

  function onMouseUp(event) {
    if (event.button !== 0) return;
    if (input.mouse.down && performance.now() - input.mouse.downAt < 220) {
      input.quickClick = true;
    }
    input.mouse.down = false;
    input.shotCharging = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  // A click anywhere also starts the match from the title screen.
  canvas.addEventListener('click', () => input.pressed.add('start'));

  // Movement direction from WASD / arrow keys, normalised.
  input.moveDir = function moveDir() {
    let x = 0;
    let y = 0;
    if (input.keys.has('left')) x -= 1;
    if (input.keys.has('right')) x += 1;
    if (input.keys.has('up')) y -= 1;
    if (input.keys.has('down')) y += 1;
    if (x === 0 && y === 0) return null;
    const len = Math.hypot(x, y);
    return { x: x / len, y: y / len };
  };

  input.isDown = function isDown(action) {
    return input.keys.has(action);
  };

  // Edge-triggered: true only on the frame the key went down.
  input.wasPressed = function wasPressed(action) {
    return input.pressed.has(action);
  };

  // Call once per frame, after the game has read the presses.
  input.endFrame = function endFrame() {
    input.pressed.clear();
    input.quickClick = false;
  };

  return input;
}
