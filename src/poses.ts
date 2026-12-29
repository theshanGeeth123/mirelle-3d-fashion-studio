// Radians and distances in the garment rig's bind space. The arm on each side
// is solved separately. All targets are evaluated before blending skeletons.
type Gesture =
  | 'rest'
  | 'hip'
  | 'out'
  | 'open'
  | 'sweep'
  | 'lapel'
  | 'high'
  | 'offer'
  | 'float'
  | 'clasp'
  | 'fold'
  | 'back'
  | 'ear'
  | 'collar'
  | 'carry'
function stance(
  twist: number,
  tilt: number,
  shift: number,
  turn: number,
  nod: number,
  lean: number,
  left: Gesture,
  right: Gesture,
  step: number,
  spread: number,
) {
  return { twist, tilt, shift, turn, nod, lean, left, right, step, spread }
}
export const stances: Record<string, ReturnType<typeof stance>> = {
  'Power suit': stance(0, 0, 0, 0, -0.034, 0, 'hip', 'hip', 0, 1.025),
  'Soft focus': stance(-0.13, -0.047, 0.2, -0.1, 0.05, 0.16, 'rest', 'float', 0.31, 0.57),
  'Left profile': stance(0.36, 0.022, -0.15, 0.65, -0.02, 0, 'rest', 'rest', 0.43, 0.71),
  'Right profile': stance(-0.36, -0.022, 0.15, -0.65, -0.02, 0, 'rest', 'rest', -0.43, 0.71),
  'First step': stance(-0.08, 0.045, -0.23, 0.1, 0.018, -0.08, 'sweep', 'rest', 0.85, 0.52),
  Catwalk: stance(0.15, -0.07, 0.19, -0.15, -0.042, 0.013, 'rest', 'sweep', -0.88, 0.44),
  Reverie: stance(0.12, 0.04, -0.1, -0.36, 0.18, -0.18, 'lapel', 'rest', 0.19, 0.67),
  'Cover pose': stance(-0.16, -0.04, 0.16, 0.19, -0.079, -0.03, 'hip', 'lapel', 0.25, 0.92),
  Couture: stance(0.05, 0.02, 0.05, -0.18, -0.053, 0.06, 'float', 'float', -0.25, 0.86),
  Greeting: stance(0.14, -0.04, 0.1, -0.27, 0.02, 0.06, 'rest', 'high', 0.2, 0.78),
  'Open arms': stance(0, 0, 0, 0, -0.07, 0, 'open', 'open', 0, 1.02),
  Presentation: stance(-0.17, 0.02, -0.13, 0.14, 0.01, 0.07, 'offer', 'hip', -0.2, 0.79),
  'Side reach': stance(0.045, 0.051, -0.19, 0.38, -0.012, 0.08, 'out', 'hip', 0.23, 0.94),
  Encore: stance(-0.035, -0.025, 0.07, -0.38, -0.09, 0.029, 'float', 'out', -0.24, 0.81),
  'At ease': stance(0.14, 0.035, -0.17, 0.11, -0.028, -0.093, 'hip', 'rest', 0.47, 0.67),
  Symmetry: stance(0, 0, 0, 0, -0.025, 0, 'rest', 'rest', 0, 0.55),
  'Three-quarter turn': stance(-0.29, 0.04, 0.22, -0.33, 0, 0.02, 'float', 'rest', 0.44, 0.72),
  'Rear shoulder look': stance(0.27, -0.06, -0.14, 0.69, -0.038, -0.032, 'hip', 'rest', -0.41, 0.78),
  'Crossed ankles': stance(-0.14, 0.058, 0.21, 0.19, 0.01, -0.07, 'sweep', 'rest', 1.04, 0.33),
  'Folded arms': stance(0.045, -0.014, 0.13, -0.09, -0.053, 0, 'fold', 'fold', 0.22, 0.85),
  'Hands behind back': stance(-0.05, 0.023, -0.1, 0.32, -0.04, -0.03, 'back', 'back', 0, 0.61),
  'Clasped hands': stance(0.015, 0, 0.01, -0.07, 0.05, 0.045, 'clasp', 'clasp', -0.15, 0.55),
  'Collar adjustment': stance(0.06, -0.04, 0.18, -0.25, 0.112, 0.008, 'collar', 'rest', 0.34, 0.77),
  'Hair tuck': stance(-0.12, 0.055, -0.12, 0.18, 0.048, 0.128, 'rest', 'ear', -0.48, 0.82),
  'Bag carry': stance(0.13, 0.025, 0.24, -0.21, -0.013, -0.044, 'lapel', 'carry', 0.51, 0.87),
  'Side step': stance(0.22, -0.079, -0.31, -0.24, 0.047, -0.14, 'float', 'sweep', -0.66, 1.35),
  'Runway pivot': stance(-0.2, -0.043, 0.17, 0.17, -0.064, 0.03, 'hip', 'float', 0.31, 0.77),
  'Walk and stop': stance(0.076, 0.027, 0.1, -0.095, 0.035, -0.036, 'rest', 'rest', -0.28, 0.69),
}
