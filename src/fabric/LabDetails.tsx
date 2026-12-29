import { Choice, Slider, Colors } from '../Inspector'
import { chooseMark, options, marks, layouts, type Finish } from './catalog'
import type { Surface } from '../catalog'

// The full Lab and the quick designer work on the same material attributes.
export function LabDetails({
  id,
  s,
  set,
}: {
  id: string
  s: Surface
  set: (a: Partial<Finish>, token?: string) => void
}) {
  const cloth = s as Surface & Finish
  const upper = options.top.includes(id) || options.layer.includes(id)
  if (!upper && !options.bottom.includes(id)) return null
  const dial = (
    field: 'px' | 'py' | 'size' | 'body' | 'sleeve' | 'repeat' | 'angle',
    title: string,
    min = -100,
    max = 100,
  ) => (
    <Slider value={cloth[field]} label={title} min={min} max={max} set={(v) => set({ [field]: v }, field)} />
  )
  return (
    <details className="labPrint" key={id}>
      <summary>Panels, lengths &amp; graphics</summary>
      {upper && !cloth.tucked && dial('body', 'Body length')}
      {['crew', 'polo', 'linen'].includes(id) && dial('sleeve', 'Sleeve length')}
      <div className="sub">Colour panels</div>
      <Choice entries={layouts} selected={cloth.layout} pick={(layout) => set({ layout })} />
      {cloth.layout !== 'Plain' && (
        <>
          {dial('angle', 'Panel angle', -90, 90)}
          {cloth.layout === 'Rugby' && dial('repeat', 'Band frequency', 0)}
          <Colors label="Panel trim" value={s.trim} set={(trim) => set({ trim }, 'panel-trim')} />
          <Colors label="Panel accent" value={s.accent} set={(accent) => set({ accent }, 'panel-accent')} />
        </>
      )}
      {upper && (
        <>
          <div className="sub">Chest graphic</div>
          <Choice entries={marks} selected={cloth.mark} pick={(mark) => set(chooseMark(cloth, mark))} />
          {cloth.mark !== 'None' && (
            <>
              {cloth.mark === 'Initials' && (
                <label className="designName">
                  Initials
                  <input
                    maxLength={3}
                    value={cloth.letter}
                    onChange={(e) =>
                      set({ letter: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') }, 'initials')
                    }
                  />
                </label>
              )}
              {cloth.mark === 'Number' && (
                <label className="designName">
                  Jersey number
                  <input
                    maxLength={2}
                    inputMode="numeric"
                    value={cloth.number}
                    onChange={(e) => set({ number: e.target.value.replace(/[^0-9]/g, '') }, 'digits')}
                  />
                </label>
              )}
              <Colors label="Graphic ink" value={cloth.ink} set={(ink) => set({ ink }, 'ink')} />
              {dial('size', 'Graphic size', 0)}
              {dial('px', 'Horizontal')}
              {dial('py', 'Vertical', 0)}
            </>
          )}
        </>
      )}
    </details>
  )
}
