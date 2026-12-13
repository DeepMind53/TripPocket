import type { PlanFeature } from '@trippocket/shared';

/** 설정 "일정"의 켜고 끄는 항목 → 이름 문구 (설정 화면·기능 안내 팝업이 함께 쓴다) */
export const PLAN_LABELS = {
  dimPastItems: 'settings.dimPast',
  planMapOpen: 'settings.planMapOpen',
  sunTimes: 'settings.sunTimes',
  legDistance: 'settings.legDistance',
  nearbyWish: 'settings.nearbyWish',
  checkoutNotice: 'settings.checkoutNotice',
  dayRecap: 'settings.dayRecap',
  nowScroll: 'settings.nowScroll',
  weatherMark: 'settings.weatherMark',
  jetLag: 'settings.jetLag',
  localHoliday: 'settings.localHoliday',
  lateNight: 'settings.lateNight',
  planB: 'settings.planB',
  placeTips: 'settings.placeTips',
  airQuality: 'settings.airQuality',
  cityIntro: 'settings.cityIntro',
  // 2026-11-10 실험실에서 정식 — 이름은 실험실에서 쓰던 문구 그대로
  offlineReady: 'labs.item.offlineReady.name',
  safetyNotice: 'labs.item.safetyNotice.name',
  festivals: 'labs.item.festivals.name',
  flightDelay: 'labs.item.flightDelay.name',
  tripMode: 'labs.item.travelMode.name',
  // 2026-11-13 실험실에서 정식
  sunsetDark: 'labs.item.sunsetDark.name',
  dayNote: 'labs.item.dayNote.name',
  nextStopDayColor: 'labs.item.nextStopDayColor.name',
  phraseOfDay: 'labs.item.phraseOfDay.name',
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
  tripRecap: 'labs.item.tripRecap.name',
  // 2026-12-12 실험실에서 정식
  groupChanges: 'labs.item.groupChanges.name',
  legSuggest: 'labs.item.legSuggest.name',
  firstTripGuide: 'labs.item.firstTripGuide.name',
  // 2026-12-14 실험실에서 정식
  airportNow: 'labs.item.airportNow.name',
  embassyContacts: 'labs.item.embassyContacts.name',
  crowdForecast: 'labs.item.crowdForecast.name',
  airportBus: 'labs.item.airportBus.name',
  cityEvents: 'labs.item.cityEvents.name',
} as const satisfies Record<PlanFeature, string>;
