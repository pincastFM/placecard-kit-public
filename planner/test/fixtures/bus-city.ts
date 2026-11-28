// A city as a TransitRouter, on a UTC clock: under 400 m on foot at 80 m a minute; further, a walk of two minutes to a
// bus every ten minutes at 300 m a minute and a walk of one minute off it. Each way lists its legs, as OTP's do. It
// imports only what 1.10.0 has, so k1110-off.test.ts runs on 1.10.0 with it. log: every request, in order.
import { meters } from '../../path/geo'
import type { TransitItinerary, TransitRequest, TransitRouter } from '../../path/transit'

const asked = (q: TransitRequest) => Date.parse(`${q.date}T${q.time}Z`)

export function busCity(log: TransitRequest[]): TransitRouter {
  const every = 10 * 60000
  return async (req) => {
    log.push(req)
    const d = meters(req.from, req.to)
    const m = d * 1.3
    const t = asked(req)
    const line: [number, number][] = [[req.from.lon, req.from.lat], [req.to.lon, req.to.lat]]
    const place = (p: { lat: number; lon: number }, name: string) => ({ name, lat: p.lat, lon: p.lon, stop: null, stopId: null, platform: null })
    const leg = (mode: string, ms: number, start: number, lm: number) => ({
      m: lm, min: ms / 60000, mode, ride: mode !== 'WALK', route: null, headsign: null, from: place(req.from, 'a'), to: place(req.to, 'b'),
      startTime: start, endTime: start + ms, stops: mode === 'WALK' ? 0 : 3, geometry: line, steps: [],
    })
    if (m < 400 * 1.3) {
      const foot = Math.round((m / 80) * 60000)
      const at = req.arriveBy ? t - foot : t
      return [{ m, min: foot / 60000, startTime: at, endTime: at + foot, walkM: m, waitMin: 0, transfers: 0, legs: [leg('WALK', foot, at, m)], geometry: line }]
    }
    const ride = Math.round((m / 300) * 60000)
    const way = (board: number): TransitItinerary => ({
      m, min: (3 * 60000 + ride) / 60000, startTime: board - 2 * 60000, endTime: board + ride + 60000, walkM: 240, waitMin: 0, transfers: 0,
      legs: [leg('WALK', 2 * 60000, board - 2 * 60000, 160), leg('BUS', ride, board, m - 240), leg('WALK', 60000, board + ride, 80)], geometry: line,
    })
    if (!req.arriveBy) return [way(Math.ceil((t + 2 * 60000) / every) * every)]
    return [way(Math.floor((t - ride - 60000) / every) * every)]
  }
}
