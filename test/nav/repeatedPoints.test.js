// @vitest-environment jsdom
// 1.27.0: a route that repeats a point (routing services do, where two legs join) steers as the same route without it.
// Before, turf threw "coordinates must contain numbers" on the first fix and the camera stopped following.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeMap, ROUTE, fakeClock } from './scenario.js'
import { createNavFollower } from '../../nav/index.js'

function walk(route) {
  const clock = fakeClock()
  document.body.innerHTML = ''
  const frames = []
  const map = new FakeMap([], { center: ROUTE[0], zoom: 18, bearing: 0 })
  const f = createNavFollower(map, { getRoute: () => route, isLocked: () => true, trace: frames })
  const [a, b] = ROUTE
  for (let i = 0; i <= 10; i++) {
    f.update({ lng: a[0] + ((b[0] - a[0]) * i) / 10, lat: a[1] + ((b[1] - a[1]) * i) / 10 })
    clock.run(1000)
  }
  return frames
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('a route with repeated points', () => {
  it('gives the same frames as the route without them', () => {
    const clean = walk(ROUTE)
    expect(clean.length).toBeGreaterThan(10)
    expect(walk(ROUTE.flatMap((p) => [p, [...p]]))).toEqual(clean)
  })
  it('counts as no route when every point is the same', () => {
    expect(walk([ROUTE[0], ROUTE[0]])).toEqual(walk([]))
  })
})
