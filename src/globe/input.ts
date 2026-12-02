/**
 * Pointer and keyboard input for the globe: drags spin it, a quick tap picks what's under the
 * finger, hovering a dot shows a pointer cursor, and the arrow keys turn it.
 */
import type { Spin } from './spin';

/** A press that moves less than this (CSS pixels) and lifts within [TAP_TIME] is a tap. */
const TAP_SLOP = 8;
const TAP_TIME = 400;
const KEY_STEP = 6;
const KEY_TURNS: Record<string, [number, number]> = {
  ArrowUp: [KEY_STEP, 0],
  ArrowDown: [-KEY_STEP, 0],
  ArrowLeft: [0, -KEY_STEP],
  ArrowRight: [0, KEY_STEP],
};

export interface InputHandlers {
  /** The globe's radius in CSS pixels, for turning drags into degrees. */
  radius(): number;
  /** Something changed; draw a frame. */
  changed(): void;
  /** A tap at ([x], [y]) in CSS pixels relative to the canvas. */
  tap(x: number, y: number, touch: boolean): void;
  /** Whether there's something to pick at ([x], [y]), for the cursor. */
  pickable(x: number, y: number): boolean;
}

/** Listens on [canvas] and returns a function that stops listening. */
export function attachInput(canvas: HTMLCanvasElement, spin: Spin, on: InputHandlers): () => void {
  let pressX = 0;
  let pressY = 0;
  let pressTime = 0;
  let travelled = 0;

  const local = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };

  const onDown = (event: PointerEvent) => {
    if (!spin.press(event.pointerId, event.clientX, event.clientY, event.timeStamp)) return;
    canvas.setPointerCapture(event.pointerId);
    pressX = event.clientX;
    pressY = event.clientY;
    pressTime = event.timeStamp;
    travelled = 0;
  };
  const onMove = (event: PointerEvent) => {
    const { pointerId, clientX, clientY, timeStamp } = event;
    if (spin.move(pointerId, clientX, clientY, timeStamp, on.radius())) {
      travelled = Math.max(travelled, Math.hypot(clientX - pressX, clientY - pressY));
      on.changed();
    } else if (!spin.dragging && event.pointerType === 'mouse') {
      const [x, y] = local(event);
      canvas.style.cursor = on.pickable(x, y) ? 'pointer' : '';
    }
  };
  const onUp = (event: PointerEvent) => {
    const wasDragging = spin.dragging;
    spin.release(event.pointerId, event.timeStamp);
    if (wasDragging && !spin.dragging && event.type === 'pointerup') {
      const quick = event.timeStamp - pressTime < TAP_TIME;
      if (quick && travelled < TAP_SLOP) {
        const [x, y] = local(event);
        on.tap(x, y, event.pointerType !== 'mouse');
      }
    }
    on.changed();
  };
  const onKey = (event: KeyboardEvent) => {
    const turn = KEY_TURNS[event.key];
    if (!turn) return;
    event.preventDefault();
    spin.nudge(turn[0], turn[1]);
    on.changed();
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('keydown', onKey);
  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('keydown', onKey);
  };
}
