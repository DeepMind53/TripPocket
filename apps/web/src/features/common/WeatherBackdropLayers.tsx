import { todayIn } from '@trippocket/shared';
import { CITIES } from '../../data/cities';
import { useTrips } from '../../data/hooks';
import { citiesOfTrip } from '../../domain/cityEvents';
import { isNightAt, moonAt, rainedWithin, skyExtras, skyHeight } from '../../domain/skyScene';
import { sunTimes } from '../../domain/sun';
import { backdropLook, nearestTrip, weatherAt } from '../../domain/weatherBackdrop';
import { timeIn, useMinuteClock } from '../../shared/hooks/useMinuteClock';
import { useWeatherDays } from './useTripWeather';
import type { SkyLayer } from './skyExtras';
import { WeatherCanvas } from './WeatherCanvas';

/**
 * 날씨 배경 그림 (실험실 weatherBackdrop, 2026-12-13 사용자 요청): 눈·비·안개·구름·자외선·미세먼지를
 * 앱 맨 뒤에 은은하게 (글자·버튼을 가리지 않게 -z, 누를 수 없음, 화면 읽기에서 빠짐).
 * 앱 화면은 가장 가까운 여행 여행지의 지금 시각 날씨 (2026-12-15 사용자 요청),
 * 여행 화면은 그 여행 여행지의 날씨·나라·도시 배경 (2026-12-16 사용자 요청). 움직임 줄이기를 켠 기기는 멈춘 그림 (index.css .wx)
 */
export default function WeatherBackdropLayers({ tripId }: { tripId?: string | undefined }) {
  const trips = useTrips();
  // 분마다 다시 그려 시간이 바뀌면 그 시각 날씨로
  const now = useMinuteClock(true);
  const opened = tripId ? trips?.find((t) => t.id === tripId && !t.deletedAt) : undefined;
  const trip = opened ?? nearestTrip(trips ?? [], todayIn());
  const date = trip ? todayIn(trip.timezone) : null;
  // 좌표가 없는 여행지(직접 적은 이름 등)는 여행 도시 목록에서 같은 이름의 도시 좌표로
  const own = trip?.destinations.find((d) => d.coords)?.coords;
  // 도시 id는 도시별 배경(citySky)에도 쓴다
  const city = trip ? citiesOfTrip(trip.destinations, CITIES)[0] : undefined;
  const coords = own ?? (city ? { lat: city.lat, lng: city.lng } : undefined);
  const days = useWeatherDays(
    date ? coords : undefined,
    trip?.timezone ?? 'Asia/Seoul',
    date ? [date] : [],
    true,
  );
  const hm =
    (trip ? timeIn(trip.timezone, now) : null) ??
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const hour = Number(hm.slice(0, 2));
  const today = date ? days[date] : undefined;
  const day = weatherAt(today, hour);
  const look = backdropLook(day, day?.air, date ?? undefined, coords?.lat);
  if (!look || !trip || !date) return null;
  // 밤하늘·나라·도시 요소 (2026-12-15 사용자 요청)
  const lat = coords?.lat ?? 37;
  const sun = coords ? sunTimes(date, coords, trip.timezone) : null;
  const night = isNightAt(hm, sun, Number(date.slice(5, 7)), lat);
  const wet = ['drizzle', 'rain', 'sleet', 'snow', 'storm'].includes(look.sky);
  const clearSky = look.sky === 'clear' || look.sky === 'partly';
  const moon = moonAt(now.getTime());
  const layer: SkyLayer = {
    night,
    height: skyHeight(hm, sun),
    // 비·눈 오는 밤도 달은 흐리게 (2026-12-16 "날씨 + 달" 조합), 뇌우만 달 없음
    moon: night && look.sky !== 'storm' ? moon : null,
    moonDim: look.sky === 'cloud' || wet,
    moonHalo: look.sky === 'fog',
    southern: lat < 0,
    stars: night && clearSky,
    extras: skyExtras({
      country: trip.destinations.find((d) => d.countryCode)?.countryCode ?? city?.cc,
      city: city?.id,
      date,
      lat,
      night,
      moon,
      clearSky,
      wet,
      temp: today?.hours?.temp[hour],
      rainedRecently: rainedWithin(today?.hours?.code, hour),
      now: hm,
      sun,
      tripEdge: date === trip.startDate || date === trip.endDate,
      sky: look.sky,
      code: day?.code,
    }),
  };
  const names = [
    look.sky,
    ...(look.wind ? ['wind'] : []),
    ...(look.uv ? ['uv'] : []),
    ...(look.dust ? ['dust'] : []),
  ];
  return (
    <div
      aria-hidden="true"
      data-testid="weather-backdrop"
      data-weather={names.join(' ')}
      data-backdrop-keep=""
      className="pointer-events-none fixed inset-0 z-[-10] overflow-hidden"
    >
      <WeatherCanvas scene={{ ...look, layer }} />
    </div>
  );
}
