// @vitest-environment jsdom
/**
 * arriveCamera (for 1.16.0) on the stand-in map: one easeTo that puts the stop at the point, the camera held while it
 * moves, and the hold released on every path (the timer, the safety, a throw, release()).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeMap, fakeClock } from './scenario.js'
import { ARRIVE_MS, arriveCamera } from '../../nav/index.js'

const STOP = [-111.6585, 40.233]
const mk = () => {
  const log = []
  return { log, map: new FakeMap(log, { center: [-111.66, 40.232], width: 390, height: 844 }) }
}
const held = (map) => Object.prototype.hasOwnProperty.call(map, 'easeTo')

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('arriveCamera', () => {
  it('stops the map, then one easeTo next frame with the offset, no padding, 1100 ms, sine in and out', () => {
    vi.useFakeTimers()
    const clock = fakeClock()
    const { log, map } = mk()
    const spy = vi.spyOn(FakeMap.prototype, 'easeTo')
    const move = arriveCamera(map, STOP, { x: 195, y: 138 })
    expect(log).toEqual(['map.stop'])
    expect(held(map)).toBe(true)
    clock.run(50)
    expect(spy).toHaveBeenCalledTimes(1)
    const o = spy.mock.calls[0][0]
    expect(o).toMatchObject({ center: STOP, offset: [0, 138 - 422], padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 1100, essential: true })
    expect(o.easing(0)).toBe(0)
    expect(o.easing(0.5)).toBeCloseTo(0.5)
    expect(o.easing(1)).toBe(1)
    expect(ARRIVE_MS).toBe(1100)
    // held: another camera call does nothing
    map.flyTo({ center: [0, 0] })
    map.jumpTo({ center: [0, 0] })
    expect(log.filter((l) => /^(flyTo|jumpTo)/.test(l))).toEqual([])
    expect(move.active).toBe(true)
    vi.advanceTimersByTime(1100 + 150)
    expect(move.active).toBe(false)
    expect(held(map)).toBe(false)
    map.jumpTo({ center: [0, 0] })
    expect(log.at(-1)).toMatch(/^jumpTo/)
  })

  it('reduced motion jumps (0 ms); the hold ends 150 ms on', () => {
    vi.useFakeTimers()
    const clock = fakeClock()
    const { map } = mk()
    const spy = vi.spyOn(FakeMap.prototype, 'easeTo')
    const move = arriveCamera(map, STOP, { x: 195, y: 138 }, { reduced: true })
    clock.run(50)
    expect(spy.mock.calls[0][0].duration).toBe(0)
    vi.advanceTimersByTime(150)
    expect(move.active).toBe(false)
  })

  it('hold: the camera stays held until release(), which is safe twice; done resolves', async () => {
    vi.useFakeTimers()
    const clock = fakeClock()
    const { map } = mk()
    const move = arriveCamera(map, STOP, { x: 255, y: 405 }, { hold: true })
    clock.run(50)
    vi.advanceTimersByTime(5000)
    expect(move.active).toBe(true)
    expect(held(map)).toBe(true)
    move.release()
    move.release()
    await move.done
    expect(held(map)).toBe(false)
  })

  it('released by the safety when the frame never runs, and at once when easeTo throws', () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', () => 1)
    const a = mk()
    const move = arriveCamera(a.map, STOP, { x: 195, y: 138 })
    vi.advanceTimersByTime(1100 + 999)
    expect(move.active).toBe(true)
    vi.advanceTimersByTime(1)
    expect(move.active).toBe(false)
    expect(held(a.map)).toBe(false)

    vi.unstubAllGlobals()
    const b = mk()
    vi.spyOn(FakeMap.prototype, 'easeTo').mockImplementation(() => { throw new Error('no style yet') })
    vi.stubGlobal('requestAnimationFrame', undefined)
    const m2 = arriveCamera(b.map, STOP, { x: 195, y: 138 })
    expect(m2.active).toBe(false)
    expect(held(b.map)).toBe(false)
  })

  it("a release puts back only its own: a hold placed on the map before it stays", () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', undefined)
    const { map } = mk()
    const theirs = () => map
    map.easeTo = theirs
    const spy = vi.spyOn(FakeMap.prototype, 'easeTo')
    const move = arriveCamera(map, STOP, { x: 195, y: 138 })
    // the move still reaches the camera
    expect(spy).toHaveBeenCalledTimes(1)
    move.release()
    expect(map.easeTo).toBe(theirs)
  })
})
