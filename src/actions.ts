// Times are seconds. The sample at duration is the same as that at zero.
// Targets are offset from the live shoulder or elbow, so short and tall
// profiles reach with their own bone lengths. Clip evaluation is stateless.
export const clips: Record<string, { seconds: number; preview: number; description: string }> = {
  'Wave hello': { seconds: 4.2, preview: 1.69, description: 'Raise a hand, wave twice and lower it.' },
  'Hair sweep': {
    seconds: 5.25,
    preview: 2.08,
    description: 'Turn the head and brush a hand by the temple.',
  },
  'Runway turn': {
    seconds: 7.4,
    preview: 4.86,
    description: 'Take measured steps, turn a full circle and settle.',
  },
  'Side steps': { seconds: 4.8, preview: 1.11, description: 'Shift weight and step out to each side.' },
  'Show the fit': { seconds: 5.5, preview: 2.4, description: 'Lift both arms to show the silhouette.' },
  'Look around': {
    seconds: 5.8,
    preview: 1.32,
    description: 'Lead with the eyes, then the head and upper body.',
  },
  'Hand to hip': {
    seconds: 5,
    preview: 1.92,
    description: 'Shift weight and settle into a hand-on-hip pose.',
  },
  'Step and bow': { seconds: 5.2, preview: 2.47, description: 'Step forward, bow and return.' },
  'Adjust collar': { seconds: 4.45, preview: 1.71, description: 'Lift one hand and adjust the neckline.' },
  'Shoulder sway': {
    seconds: 5.85,
    preview: 1.37,
    description: 'Settle from shoulder to shoulder, with trailing arms.',
  },
}
export const actions = Object.keys(clips)
export const isAction = (n: string) => Object.hasOwn(clips, n)
export const animated = (n: string) => isAction(n) || ['Walk', 'Runway pivot', 'Walk and stop'].includes(n)
const ease = (v: number) => {
  const u = Math.max(0, Math.min(1, v))
  return u * u * u * (10 + u * (6 * u - 15))
}
const pi = Math.PI
const { sin, cos } = Math
export function motionAt(name: string, time: number) {
  if (!isAction(name)) return
  const duration = clips[name].seconds
  const f = (((time % duration) + duration) % duration) / duration
  const t = 2 * pi * f
  const window = (a: number, b: number, c: number, d: number) =>
    ease((f - a) / (b - a)) * (1 - ease((f - c) / (d - c)))
  const climb = window(0.02, 0.32, 0.65, 0.966)
  const cadence = window(0.06, 0.26, 0.75, 0.972)
  const wave = sin(t),
    back = sin(t - 0.76)
  const m = {
    weight: 0,
    twist: 0,
    shoulder: 0,
    yaw: 0,
    turn: 0,
    lean: 0,
    nod: 0,
    bow: 0,
    look: 0,
    hip: 0,
    reach: 0,
    gesture: '',
    accent: 0,
    step: 0,
    stride: 0,
    swing: 0,
    lead: 0,
    slide: 0,
    lift: 0,
    arm: 0,
    travel: 0,
    roll: 0,
  }
  switch (name) {
    case 'Wave hello': {
      m.gesture = 'wave'
      m.reach = climb
      m.accent = sin((f - 0.265) * pi * 9) * cadence
      m.shoulder = 0.035 * climb
      m.turn = -0.12 * climb
      m.twist = 0.108 * climb
      m.nod = 0.115 * window(0.11, 0.26, 0.27, 0.44)
      m.lean = 0.095 * climb
      m.weight = 0.165 * climb
      break
    }
    case 'Hair sweep': {
      m.gesture = 'hair'
      m.reach = climb
      m.accent = window(0.31, 0.56, 0.72, 0.93)
      m.shoulder = -0.041 * climb
      m.turn = 0.262 * window(0.09, 0.366, 0.59, 0.88)
      m.lean = -0.061 * climb
      m.nod = 0.087 * window(0.05, 0.271, 0.31, 0.61)
      m.weight = -0.163 * climb
      m.twist = 0.115 * climb
      break
    }
    case 'Runway turn': {
      const around = ease((f - 0.19) / 0.64)
      m.yaw = 2 * pi * around
      m.swing = sin(4 * t) * cadence
      m.stride = cos(4 * t) * cadence
      m.step = 0.805 * m.swing
      m.lift = 0.34 * cadence
      m.roll = cos(4 * t)
      m.shoulder = -0.033 * m.stride
      m.weight = -0.142 * m.stride
      m.turn = 0.295 * window(0.097, 0.258, 0.667, 0.827) - 0.219 * window(0.657, 0.792, 0.85, 0.95)
      m.twist = 0.12 * cadence - 0.068 * m.swing
      m.arm = -0.44 * m.swing
      m.look = 0.005 * sin(t) * cadence
      break
    }
    case 'Side steps': {
      m.slide = 0.496 * wave ** 3
      m.weight = 0.36 * wave
      m.lift = 0.218 * sin(2 * t) ** 2
      m.lead = wave
      m.twist = 0.128 * back
      m.turn = -0.18 * wave
      m.arm = 0.193 * back
      m.lean = -0.048 * wave
      m.shoulder = -0.074 * wave
      m.hip = 0.043 * wave
      break
    }
    case 'Show the fit': {
      m.gesture = 'display'
      m.reach = climb
      m.accent = sin(t) * climb
      m.weight = -0.133 * m.accent
      m.turn = -0.275 * sin(t) * cadence
      m.twist = 0.281 * sin(t - 0.74) * cadence
      m.lean = -0.037 * climb
      m.nod = -0.069 * climb + 0.12 * window(0.07, 0.24, 0.26, 0.45)
      break
    }
    case 'Look around': {
      m.turn = 0.637 * wave
      m.lean = 0.081 * wave
      m.twist = 0.17 * back
      m.weight = -0.104 * wave
      m.shoulder = 0.027 * back
      m.nod = 0.035 - 0.079 * cos(2 * t)
      m.look = 0.0099 * sin(t + 0.68)
      break
    }
    case 'Hand to hip': {
      m.gesture = 'hip'
      m.reach = climb
      m.hip = -0.046 * climb
      m.weight = -0.203 * climb
      m.turn = -0.178 * climb
      m.twist = 0.206 * climb
      m.shoulder = 0.052 * climb
      m.lean = -0.058 * climb
      m.nod = -0.052 * climb
      break
    }
    case 'Step and bow': {
      const bow = window(0.236, 0.445, 0.526, 0.765)
      m.step = 0.619 * window(0.01, 0.24, 0.76, 0.995)
      m.swing = m.step
      m.lift = 0.301 * (window(0.015, 0.11, 0.126, 0.233) + window(0.77, 0.869, 0.889, 0.986))
      m.lead = 1
      m.travel = 0.289 * climb
      m.bow = 0.196 * bow
      m.nod = 0.2 * bow
      m.weight = 0.108 * climb
      m.arm = 0.17 * bow
      m.twist = -0.055 * climb
      break
    }
    case 'Adjust collar': {
      m.gesture = 'adjust'
      m.reach = climb
      m.accent = sin(3 * t) * cadence
      m.nod = 0.174 * climb
      m.turn = -0.167 * climb
      m.lean = 0.062 * climb
      m.weight = -0.09 * climb
      m.twist = 0.081 * climb
      break
    }
    case 'Shoulder sway': {
      m.twist = 0.249 * wave
      m.shoulder = 0.089 * back
      m.weight = -0.235 * back
      m.turn = -0.29 * wave
      m.lean = 0.07 * sin(t + 0.5)
      m.hip = -0.048 * back
      m.arm = -0.174 * wave
      m.nod = 0.078 * cos(2 * t + 0.8)
      break
    }
  }
  return m
}
export type ActionSample = NonNullable<ReturnType<typeof motionAt>>
