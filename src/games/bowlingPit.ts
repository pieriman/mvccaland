/**
 * Pure geometry & pit-absorption constants for the 3D Bowling Tipografico recessed rear pin pit.
 *
 * Pin layout reference:
 *  - Row 1 (headpin): z = -5.60
 *  - Row 2:           z = -6.32
 *  - Row 3:           z = -7.04
 *  - Row 4 (back):    z = -7.76  (base radius 0.23m -> back edge at z = -7.99m)
 *
 * The solid lane deck terminates sharply at BOWLING_PIT_START_Z (-8.35m), giving standing
 * back-row pins a clean 0.36m support margin while opening a true depressed 2.15m-long shaft
 * behind them down to BOWLING_PIT_FLOOR_Y (-2.35m) with a soft shock-absorbing back curtain.
 */
export const BOWLING_LANE_FRONT_Z = 10.25;
export const BOWLING_PIT_START_Z = -8.35;
export const BOWLING_PIT_BACK_Z = -10.5;
export const BOWLING_PIT_HALF_WIDTH = 1.82;
export const BOWLING_PIT_FLOOR_Y = -2.35;
export const BOWLING_PIT_HIDE_Y = -1.35;
export const BOWLING_CUSHION_ZONE_Z = -9.65;

export const BOWLING_LANE_LENGTH = BOWLING_LANE_FRONT_Z - BOWLING_PIT_START_Z; // 18.6m
export const BOWLING_LANE_CENTER_Z = (BOWLING_LANE_FRONT_Z + BOWLING_PIT_START_Z) * 0.5; // +0.95m
export const BOWLING_PIT_DEPTH_Z = BOWLING_PIT_START_Z - BOWLING_PIT_BACK_Z; // 2.15m
export const BOWLING_PIT_CENTER_Z = (BOWLING_PIT_START_Z + BOWLING_PIT_BACK_Z) * 0.5; // -9.425m

export const BOWLING_PIN_HEAD_Z = -5.6;
export const BOWLING_PIN_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [-0.44, -0.72],
  [0.44, -0.72],
  [-0.88, -1.44],
  [0, -1.44],
  [0.88, -1.44],
  [-1.32, -2.16],
  [-0.44, -2.16],
  [0.44, -2.16],
  [1.32, -2.16],
];

/** Returns true once a ball or pin has dropped cleanly inside the depressed rear pit shaft. */
export function isBelowPinPitHideDepth(y: number): boolean {
  return y <= BOWLING_PIT_HIDE_Y;
}

/** Returns true when a bowling pin should be hidden/swept and guaranteed scored as knocked down. */
export function isInRearPinPit(z: number, y: number): boolean {
  return z < BOWLING_PIT_START_Z - 0.12 && y < 0.25;
}

/**
 * Damps rebound velocity when a ball or pin hits the rear rubber shock curtain so objects
 * absorb impact and drop straight down into the depressed pit instead of bouncing back onto the lane.
 */
export function dampPitCushionVelocity(
  z: number,
  y: number,
  vx: number,
  vy: number,
  vz: number,
  dt: number
): { vx: number; vy: number; vz: number; damped: boolean } {
  if (z > BOWLING_CUSHION_ZONE_Z || y <= BOWLING_PIT_HIDE_Y) {
    return { vx, vy, vz, damped: false };
  }
  const damp = Math.exp(-dt * 8.5);
  // Prevent lively rebounds back toward the lane (+Z)
  const nextVz = vz > 0 ? vz * 0.18 : vz * damp;
  const nextVx = vx * damp;
  // Encourage clean downward drop into the pit mouth
  const nextVy = Math.min(vy, -1.2);
  return { vx: nextVx, vy: nextVy, vz: nextVz, damped: true };
}
