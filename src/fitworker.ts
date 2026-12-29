import { calibration } from './measure'
import { decode } from './assets'
self.onmessage = (e) => {
  const { a, b, shape, targets, locks } = e.data
  self.postMessage(calibration(decode(a), decode(b)).solve(shape, targets, locks))
}
