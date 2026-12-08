// The planner: two solvers, one record (kit CONTRACT.md).
export { solvePath, planItinerary, planInput, PLAN_VERSION } from './path/index'
export type { PathPlan, NamedWalk, NamedDirections, StreetMode, PathRequest, PathOptions } from './path/index'
// 1.7.0: the time rule, the player's own stops, and transit (the router's interface and its OTP helpers)
export type { PlanWhen, WhenKind, WhenTime } from './path/when'
export { WhenError, LEAVE_GRACE_MIN } from './path/when'
// 1.8.0: the clock helpers, so a host reads a place's wall clock as the planner does
export { wallOf, epochOf, clockAt } from './path/when'
export type { Via, ViaPass } from './path/vias'
export { buildOtpPlanQuery, otpPlanToLegs, decodePolyline, OTP_PLAN_QUERY } from './path/transit'
export type { TransitRouter, TransitRequest, TransitItinerary, TransitLeg, TransitPlace, TransitRoute, TransitStep } from './path/transit'
// 1.10.0: how a transit path asks the router (solvePath's opts.transitAsk) and the walk estimate it uses
export { TRANSIT_WALK } from './path/transit'
export type { TransitAsk, TransitWalkFit } from './path/transit'
// 1.11.0: the pace's cap on a path's cards (solvePath's opts.paceMin), as PathPlan.pace reports it
export type { PaceRead } from './path/pace'
// 1.20.0: dealPath, the walkable route dealer
export { dealPath } from './path/index'
export type { DealableCard, DealPathOptions, DealPathResult } from './path/index'
export { MODES, meters, estMin, estM, reachM } from './path/geo'
export type { PlanRequest, Candidate, PlanEnd, ItineraryRecord, ItineraryStop } from './path/types'
export { solveDay, handToDay, dayCore, handEntry, DAY_DEFAULTS, DAY_HOURS, fullRules } from './day/index'
export type { Day, DayCore, DayInput, DaySlot, DayLeftOver, DayWindow, HandEntry, DayRules, DayLabels, Meal, Hours, Occurrence, ChipFamily, LatLng } from './day/index'
export { validateRecord, upgradeV1, toV1, fromDay, toDay } from './record'
export type { Check, UpgradeOptions, RecordMeta } from './record'
export type { Directions, TimedWalk } from './directions'
export * from '../contract/record'
