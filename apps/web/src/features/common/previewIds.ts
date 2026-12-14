/** [샘플]이 있는 기능 (설정 "일정" 항목·실험실) */
export type PreviewId =
  | 'dimPastItems'
  | 'planMapOpen'
  | 'sunTimes'
  | 'legDistance'
  | 'compactList'
  | 'nearbyWish'
  | 'checkoutNotice'
  | 'dayRecap'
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
  | 'placeTips'
  | 'airQuality'
  | 'cityIntro'
  | 'planB'
  | 'safetyNotice'
  | 'festivals'
  | 'flightDelay'
  | 'travelMode'
  | 'tripMode'
  | 'lodgingPrice'
  | 'routeMap'
  | 'nextStopDayColor'
  | 'sunsetDark'
  | 'dayNote'
  | 'phraseOfDay'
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
  | 'tripRecap'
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
  | 'cityEvents'
  | 'weatherBackdrop'
  | 'packAssignee'
  | 'fxTarget'
  | 'tripCover'
  | 'tourNear'
  | 'wikiNear'
  | 'fxTrend'
  | 'quietDay'
  | 'conceptPacking'
  | 'checkinOpen'
  | 'quickTimes'
  | 'chosungSearch';

const IDS: readonly string[] = [
  'dimPastItems',
  'planMapOpen',
  'sunTimes',
  'legDistance',
  'compactList',
  'nearbyWish',
  'checkoutNotice',
  'dayRecap',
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
  'placeTips',
  'airQuality',
  'cityIntro',
  'planB',
  'safetyNotice',
  'festivals',
  'flightDelay',
  'travelMode',
  'tripMode',
  'lodgingPrice',
  'routeMap',
  'nextStopDayColor',
  'sunsetDark',
  'dayNote',
  'phraseOfDay',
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
  'tripRecap',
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
  'cityEvents',
  'weatherBackdrop',
  'packAssignee',
  'fxTarget',
  'tripCover',
  'tourNear',
  'wikiNear',
  'fxTrend',
  'quietDay',
  'conceptPacking',
  'checkinOpen',
  'quickTimes',
  'chosungSearch',
];

export const hasPreview = (id: string): id is PreviewId => IDS.includes(id);
