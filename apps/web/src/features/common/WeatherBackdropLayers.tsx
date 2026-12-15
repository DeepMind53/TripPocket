import { todayIn } from '@trippocket/shared';
import { CITIES } from '../../data/cities';
import { useTrips } from '../../data/hooks';
import { citiesOfTrip } from '../../domain/cityEvents';
import { backdropLook, nearestTrip, weatherAt } from '../../domain/weatherBackdrop';
import { timeIn, useMinuteClock } from '../../shared/hooks/useMinuteClock';
import { useWeatherDays } from './useTripWeather';
import { WeatherCanvas } from './WeatherCanvas';

/**
 * 날씨 배경 그림 (실험실 weatherBackdrop, 2026-12-13 사용자 요청): 눈·비·안개·구름·자외선·미세먼지를
 * 앱 맨 뒤에 은은하게 (글자·버튼을 가리지 않게 -z, 누를 수 없음, 화면 읽기에서 빠짐).
 * 어느 화면이든 가장 가까운 여행 여행지의 지금 시각 날씨 (2026-12-15 사용자 요청). 움직임 줄이기를 켠 기기는 멈춘 그림 (index.css .wx)
 */
export default function WeatherBackdropLayers() {
  const trips = useTrips();
  // 분마다 다시 그려 시간이 바뀌면 그 시각 날씨로
  const now = useMinuteClock(true);
  const trip = nearestTrip(trips ?? [], todayIn());
  const date = trip ? todayIn(trip.timezone) : null;
  // 좌표가 없는 여행지(직접 적은 이름 등)는 여행 도시 목록에서 같은 이름의 도시 좌표로
  const own = trip?.destinations.find((d) => d.coords)?.coords;
  const city = !own && trip ? citiesOfTrip(trip.destinations, CITIES)[0] : undefined;
  const coords = own ?? (city ? { lat: city.lat, lng: city.lng } : undefined);
  const days = useWeatherDays(
    date ? coords : undefined,
    trip?.timezone ?? 'Asia/Seoul',
    date ? [date] : [],
    true,
  );
  const hour = Number((trip ? timeIn(trip.timezone, now) : null)?.slice(0, 2) ?? now.getHours());
  const day = weatherAt(date ? days[date] : undefined, hour);
  const look = backdropLook(day, day?.air, date ?? undefined, coords?.lat);
  if (!look) return null;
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
      className="pointer-events-none fixed inset-0 z-[-10] overflow-hidden"
    >
      <WeatherCanvas scene={look} />
    </div>
  );
}
