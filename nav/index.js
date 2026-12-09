// The kit's nav (kit CONTRACT.md): the real-GPS navigation camera, moved from NYID
// lib/map/navFollow.js, and (for 1.16.0) arriveCamera, the move that frames a stop as its card comes up.
// For 1.21.0 (DM-031): the follower can follow again on its own (onRelock) and lets real walking beat the
// route; createMoveHeading reads a walker's real direction for a page that turns the map itself.
// Framework-free ESM; the map comes in, and the DOM and requestAnimationFrame are used only when it
// runs. Its one dependency is turf's modular packages.
export { createNavFollower } from './navFollow.js'
export { createMoveHeading } from './moveHeading.js'
export { arriveCamera, ARRIVE_MS } from './arriveCamera.js'
export const CONTRACT_VERSION = '1.20.0'
