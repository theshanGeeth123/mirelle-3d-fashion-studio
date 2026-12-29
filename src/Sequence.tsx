import { useEffect, useState, useRef } from 'react'
import { animated } from './actions'
import { clipDuration } from './motion'
import { Play, Plus, ChevronUp, ChevronDown, Square, X } from 'lucide-react'

const key = 'maison.actionOrder.1'
export function readOrder(): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(key) || 'null')
    if (Array.isArray(a)) return a.filter((n) => typeof n === 'string' && animated(n)).slice(0, 12)
  } catch {}
  return ['Wave hello', 'Runway turn', 'Hand to hip']
}

export function Sequence({ name }: { name: string }) {
  const [order, save] = useState(readOrder)
  const [playing, track] = useState(-1)
  const [expanded, open] = useState(false)
  const [message, note] = useState('')
  const [loop, repeat] = useState(false)
  const active = useRef(-1)
  useEffect(() => {
    const on = (e: Event) => {
      const pos = (e as CustomEvent<number>).detail
      active.current = pos
      track(pos)
    }
    window.addEventListener('maison-now', on)
    return () => {
      window.removeEventListener('maison-now', on)
      if (active.current >= 0) window.dispatchEvent(new Event('maison-endlist'))
    }
  }, [])
  function stop() {
    window.dispatchEvent(new Event('maison-endlist'))
  }
  function update(list: string[]) {
    stop()
    save(list)
    try {
      localStorage.setItem(key, JSON.stringify(list))
      note('Saved on this device')
    } catch {
      note('Available in this tab')
    }
  }
  function move(i: number, j: number) {
    const next = order.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    update(next)
  }
  function start() {
    if (!order.length) return
    window.dispatchEvent(new CustomEvent('maison-queue', { detail: { items: order, loop } }))
  }
  return (
    <div className="sequence">
      <div className="seqHead">
        <button onClick={() => open(!expanded)} aria-expanded={expanded} aria-label="Edit sequence">
          Sequence · {order.length} <span>{order.reduce((a, n) => a + clipDuration(n), 0).toFixed(1)}s</span>
          {expanded ? <ChevronUp /> : <ChevronDown />}
        </button>
        <button
          title="Add selected action"
          aria-label="Add to sequence"
          disabled={!animated(name) || order.length >= 12}
          onClick={() => {
            update([...order, name])
            open(true)
          }}
        >
          <Plus />
        </button>
        {playing >= 0 ? (
          <button className="run" aria-label="Stop sequence" onClick={stop}>
            <Square /> Stop
          </button>
        ) : (
          <button className="run" aria-label="Play sequence" onClick={start} disabled={!order.length}>
            <Play /> Play
          </button>
        )}
      </div>
      {playing >= 0 && (
        <div className="now" aria-live="polite">
          {playing + 1} / {order.length}　{order[playing]}
        </div>
      )}
      {expanded && (
        <div className="seqContent">
          {order.map((n, i) => (
            <div className="queued" key={i} aria-current={playing === i}>
              <span>
                {i + 1}　{n}
              </span>
              <button
                disabled={!i}
                aria-label={'Move action ' + (i + 1) + ' up'}
                onClick={() => move(i, i - 1)}
              >
                <ChevronUp />
              </button>
              <button
                disabled={i + 1 === order.length}
                aria-label={'Move action ' + (i + 1) + ' down'}
                onClick={() => move(i, i + 1)}
              >
                <ChevronDown />
              </button>
              <button
                aria-label={'Remove action ' + (i + 1)}
                onClick={() => update(order.filter((_, idx) => idx !== i))}
              >
                <X />
              </button>
            </div>
          ))}
          <div className="seqFoot">
            <label>
              <input type="checkbox" disabled={playing >= 0} checked={loop} onChange={() => repeat(!loop)} />{' '}
              Repeat
            </label>
            <button disabled={!order.length} onClick={() => update([])}>
              Clear list
            </button>
          </div>
          <div className="seqNote">
            {order.length === 12
              ? '12 actions maximum'
              : !animated(name)
                ? 'Select an action below, then press +.'
                : message || 'Press + to add ' + name + '.'}
          </div>
        </div>
      )}
    </div>
  )
}
