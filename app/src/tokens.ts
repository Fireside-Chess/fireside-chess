// Motion tokens from docs/motion-spec.md. Heights in board squares, times in ms.
// The object is mutable so the tuning panel's sliders can change it live.
export const tokens = {
  liftHover: 0.30, hoverMs: 120,
  carryPeak: 0.40, carryPeakPerSq: 0.05, carryPeakMax: 0.75,
  knightPeak: 0.65, knightMs: 380,
  slideLift: 0.015,
  carryBase: 230, carryPerSqrt: 85, carryMin: 280, carryMax: 560,
  slideBase: 200, slidePerSq: 70,
  placeMs: 110,
  settleMs: 180, settleSink: 0.008,
  returnMs: 260,
  captureLeadMs: 80, captureRowMs: 520, captureRowPeak: 0.35,
  castleRookDelay: 120, castleRookMs: 420, castleRookPeak: 0.55,
  tiltCarryDeg: 4, tiltDragDeg: 6,
  followOmega: 28, followOmegaHeavy: 24, followDamping: 0.9,
  botSpeed: 1.15, botDelayMs: 250,
  checkDelayMs: 60,
  speed: 1, // Move speed setting: Relaxed 1.2, Standard 1, Brisk 0.7, Instant 0
};
export type Tokens = typeof tokens;

export const SPEEDS = { Relaxed: 1.2, Standard: 1, Brisk: 0.7, Instant: 0 } as const;
