import type { PlanFeature } from '@trippocket/shared';

/** 설정 "일정"의 켜고 끄는 항목 → 이름 문구 (설정 화면·기능 안내 팝업이 함께 쓴다) */
export const PLAN_LABELS = {
  planMapOpen: 'settings.planMapOpen',
  nearbyWish: 'settings.nearbyWish',
  lateNight: 'settings.lateNight',
  planB: 'settings.planB',
  // 2026-11-10 실험실에서 정식 — 이름은 실험실에서 쓰던 문구 그대로
  flightDelay: 'labs.item.flightDelay.name',
  tripMode: 'labs.item.travelMode.name',
  // 2026-11-13 실험실에서 정식
  sunsetDark: 'labs.item.sunsetDark.name',
  dayNote: 'settings.tripRecord',
  nextStopDayColor: 'labs.item.nextStopDayColor.name',
  bestWalkTime: 'labs.item.bestWalkTime.name',
  daylightLeft: 'labs.item.daylightLeft.name',
  shorterOrder: 'labs.item.shorterOrder.name',
  // 2026-12-05 실험실에서 정식 — 이름은 실험실에서 쓰던 문구 그대로
  leavePush: 'labs.item.leavePush.name',
  meetup: 'labs.item.meetup.name',
  tripMark: 'labs.item.tripMark.name',
  dayDistance: 'labs.item.dayDistance.name',
  luggageHold: 'labs.item.luggageHold.name',
  stationToStay: 'labs.item.stationToStay.name',
  rainHours: 'labs.item.rainHours.name',
  // 2026-12-12 실험실에서 정식
  groupChanges: 'labs.item.groupChanges.name',
  legSuggest: 'labs.item.legSuggest.name',
  // 2026-12-14 실험실에서 정식
  airportNow: 'labs.item.airportNow.name',
  embassyContacts: 'labs.item.embassyContacts.name',
  airportBus: 'labs.item.airportBus.name',
  dayLegMode: 'labs.item.dayLegMode.name',
  // 2026-12-15 실험실에서 정식
  jetLagPlan: 'labs.item.jetLagPlan.name',
  // 2026-12-22 실험실에서 정식
  packAssignee: 'labs.item.packAssignee.name',
  conceptPacking: 'labs.item.conceptPacking.name',
  customsCheck: 'labs.item.customsCheck.name',
  starNight: 'labs.item.starNight.name',
  // 2026-12-28 실험실에서 정식
  outfitTip: 'labs.item.outfitTip.name',
  pastStamp: 'labs.item.pastStamp.name',
} as const satisfies Record<PlanFeature, string>;
