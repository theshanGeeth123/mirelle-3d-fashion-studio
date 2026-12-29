// Pose families and joint targets. All positions are solved in unscaled rig
// space. A pose never changes the wearer's body dimensions or selected look.
export const scenes = [
  'Table edge',
  'Ankles together',
  'Leg extension',
  'Table stretch',
  'Knees up',
  'Table recline',
  'One knee up',
  'Table turn',
  'Floor rest',
  'Soft arch',
  'Knee fold',
  'Overhead stretch',
  'Long sit',
  'Floor tuck',
  'Floor lean',
  'Mat stretch',
]
export type Place = 'Floor' | 'Table'
export const place = (name: string): Place | undefined => {
  const id = scenes.indexOf(name)
  return id < 0 ? undefined : id < 8 ? 'Table' : 'Floor'
}
export function setting(name: string) {
  const id = scenes.indexOf(name)
  if (id < 0) return
  const table = id < 8,
    flat = id >= 8 && id < 12,
    edge = id < 3 || id === 7
  const high = id === 4 || id === 6 || id === 13
  const seat = table ? (edge ? 6.98 : 4.45) : 0.045
  // Rotate the whole set under the lens. Changing the camera still gives
  // direct, unbounded orbit control with a consistent portrait direction.
  const yaw = [
    0.46, 0.7, 0.87, 1.05, 0.87, 1.14, 1.02, -0.66, 1.42, 1.84, 1.12, 1.57, 1.14, 0.92, 1.21, 1.29,
  ][id]
  return { id, table, flat, edge, high, seat, yaw }
}
export type Setting = NonNullable<ReturnType<typeof setting>>
