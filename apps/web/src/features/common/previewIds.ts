/** [샘플]이 있는 기능 (설정 "일정" 항목·실험실) */
export type PreviewId =
  | 'dimPastItems'
  | 'planMapOpen'
  | 'sunTimes'
  | 'legDistance'
  | 'compactList'
  | 'nearbyWish'
  | 'checkoutNotice'
  | 'nowScroll'
  | 'weatherMark'
  | 'jetLag'
  | 'localHoliday'
  | 'lateNight'
  | 'transitGuide'
  | 'nearbyFind'
  | 'arrivalRoute'
  | 'missingStay'
  | 'offlineReady'
  | 'airQuality'
  | 'planB'
  | 'safetyNotice'
  | 'flightDelay'
  | 'travelMode'
  | 'tripMode'
  | 'lodgingPrice'
  | 'routeMap'
  | 'nextStopDayColor'
  | 'sunsetDark'
  | 'dayNote'
  | 'bestWalkTime'
  | 'daylightLeft'
  | 'shorterOrder'
  | 'bulkAdd'
  | 'mapLink'
  | 'splitBill'
  | 'leavePush'
  | 'todayShare'
  | 'meetup'
  | 'tripMark'
  | 'restaurantReserve'
  | 'bookingDrift'
  | 'dayDistance'
  | 'luggageHold'
  | 'stationToStay'
  | 'rainHours'
  | 'offlinePrep'
  | 'passportWarn'
  | 'syncLine'
  | 'savedToPlan'
  | 'packCheck'
  | 'taxiPick'
  | 'cloneTrip'
  | 'undatedTrip'
  | 'pasteBooking'
  | 'groupChanges'
  | 'dayLegMode'
  | 'legSuggest'
  | 'noPlaceFix'
  | 'helpSearch'
  | 'firstTripGuide'
  | 'osmHours'
  | 'beachSea'
  | 'trainRun'
  | 'ferryStatus'
  | 'quarantineRegion'
  | 'airportNow'
  | 'embassyContacts'
  | 'crowdForecast'
  | 'airportBus'
  | 'weatherBackdrop'
  | 'packAssignee'
  | 'fxTarget'
  | 'tripCover'
  | 'fxTrend'
  | 'quietDay'
  | 'conceptPacking'
  | 'climateOdds'
  | 'closedDayCheck'
  | 'landingFirstHour'
  | 'transferGap'
  | 'lostPassportSteps'
  | 'fxYearRange'
  | 'jetLagPlan'
  | 'checkinOpen'
  | 'quickTimes'
  | 'chosungSearch'
  | 'cityWiki';

const IDS: readonly string[] = [
  'dimPastItems',
  'planMapOpen',
  'sunTimes',
  'legDistance',
  'compactList',
  'nearbyWish',
  'checkoutNotice',
  'nowScroll',
  'weatherMark',
  'jetLag',
  'localHoliday',
  'lateNight',
  'transitGuide',
  'nearbyFind',
  'arrivalRoute',
  'missingStay',
  'offlineReady',
  'airQuality',
  'planB',
  'safetyNotice',
  'flightDelay',
  'travelMode',
  'tripMode',
  'lodgingPrice',
  'routeMap',
  'nextStopDayColor',
  'sunsetDark',
  'dayNote',
  'bestWalkTime',
  'daylightLeft',
  'shorterOrder',
  'bulkAdd',
  'mapLink',
  'splitBill',
  'leavePush',
  'todayShare',
  'meetup',
  'tripMark',
  'restaurantReserve',
  'bookingDrift',
  'dayDistance',
  'luggageHold',
  'stationToStay',
  'rainHours',
  'offlinePrep',
  'passportWarn',
  'syncLine',
  'savedToPlan',
  'packCheck',
  'taxiPick',
  'cloneTrip',
  'undatedTrip',
  'pasteBooking',
  'groupChanges',
  'dayLegMode',
  'legSuggest',
  'noPlaceFix',
  'helpSearch',
  'firstTripGuide',
  'osmHours',
  'beachSea',
  'trainRun',
  'ferryStatus',
  'quarantineRegion',
  'airportNow',
  'embassyContacts',
  'crowdForecast',
  'airportBus',
  'weatherBackdrop',
  'packAssignee',
  'fxTarget',
  'tripCover',
  'fxTrend',
  'quietDay',
  'conceptPacking',
  'climateOdds',
  'closedDayCheck',
  'landingFirstHour',
  'transferGap',
  'lostPassportSteps',
  'fxYearRange',
  'jetLagPlan',
  'checkinOpen',
  'quickTimes',
  'chosungSearch',
  'cityWiki',
];

export const hasPreview = (id: string): id is PreviewId => IDS.includes(id);
