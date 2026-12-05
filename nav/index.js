// The kit's nav (kit CONTRACT.md): the real-GPS navigation camera, moved from NYID
// lib/map/navFollow.js, and (for 1.16.0) arriveCamera, the move that frames a stop as its card comes up.
// Framework-free ESM; the map comes in, and the DOM and requestAnimationFrame are used only when it
// runs. Its one dependency is turf's modular packages.
export { createNavFollower } from './navFollow.js'
export { arriveCamera, ARRIVE_MS } from './arriveCamera.js'
export const CONTRACT_VERSION = '1.17.0'
