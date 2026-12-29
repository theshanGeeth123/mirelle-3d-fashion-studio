import type { Values } from './catalog'
export const centimeters = (h: Values) => 10 * (1 + h.height * 0.00095)
