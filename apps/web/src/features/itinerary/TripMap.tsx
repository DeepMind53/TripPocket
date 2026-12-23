import { DAY_COLORS, dayInkHex } from '../../shared/ui/routeColor';
import type { ItineraryItem, LocalDate, Trip } from '@trippocket/shared';
import { useDomesticMap } from '../../data/mapChoice';
import { DomesticMapChoice } from '../common/DomesticMapChoice';
import { Minimize2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fitPoints } from '../../domain/bookingPlan';
import { cn } from '../../shared/lib/cn';
import { IconButton } from '../../shared/ui';
import { isDomesticTrip } from '../../domain/tripPlace';
import { useTranslation } from '../../i18n';
import {
  chooseProvider,
  mountMap,
  type ActiveMapId,
  type LatLng,
  type MapHandle,
  type MapMarker,
} from '../../shared/maps';
import { compareKeys } from '@trippocket/shared';
import { mapAllowed, reportMapLoad } from '../../data/api/usage';
import { placeSearchLinks } from '../../shared/lib/fallbackLinks';
import { FallbackLinks } from '../common/FallbackLinks';
import { OfflineNote } from '../common/OfflineNote';

/** "장소를 검색해 고른 일정만 표시" 안내는 이 기기에서 처음 한 번만 (사용자 요청 2026-10-24) */
const HINT_KEY = 'tp-map-hint-seen';
const HINT_MS = 5000;
const hintSeen = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
};

/** 날짜 색 토큰 → 실제 색 (지도 핀 SVG는 CSS 변수를 못 쓴다) */
const dayHex = (index: number) =>
  getComputedStyle(document.documentElement)
    .getPropertyValue(`--tp-day-${(index % DAY_COLORS) + 1}`)
    .trim() || '#2F6BFF';
/** 핀 번호 글자색 — 핀은 테마와 상관없이 흰 바탕이라 라이트 값 (4.5:1) */
const pinInk = dayInkHex;

/**
 * S-10 위쪽 지도 (17단계): 일차별 색 번호 핀 + 순서선, 핀을 누르면 그 일정 상세.
 * 지도 SDK는 지도를 열 때만 불러오고(무료 사용량 절약), 오프라인·키 없음은 안내만.
 * Google 약관: Google에서 받은 좌표는 네이버 지도 위에 올리지 않는다 (docs/10 §2.1)
 */
export type MapSize = 'small' | 'large' | 'full';

/** 꾹 누르기로 보는 시간·허용 움직임 (지도를 끌면 취소) */
const LONG_PRESS_MS = 500;
const LONG_PRESS_MOVE = 10;

export function TripMap({
  trip,
  items,
  lodgings = [],
  dayIndexOf,
  onSelect,
  size = 'small',
  focus,
  onSizeChange,
  exitOf = () => undefined,
}: {
  trip: Trip;
  items: readonly ItineraryItem[];
  /** 그날 묵는 숙소 (예약) — 번호 없는 숙소 핀 (2026-11-25 사용자 요청) */
  lodgings?: readonly { id: string; title: string; position: LatLng }[];
  dayIndexOf: (date: LocalDate) => number;
  onSelect: (item: ItineraryItem) => void;
  /** small = 일정 위 작은 지도(누르면 크게), large = 화면 대부분, full = 지도만 전체 화면 (꾹 누르기) */
  size?: MapSize;
  /** 크게 보기에서 고른 일정 — 지도를 그 핀으로 옮긴다 */
  focus?: ItineraryItem | undefined;
  onSizeChange?: (size: MapSize) => void;
  /** 기차·버스 예약 일정의 도착역 — 순서선이 출발역 → 도착역 → 다음 장소 (2026-12-03) */
  exitOf?: (item: ItineraryItem) => { name?: string | undefined; coords: LatLng } | undefined;
}) {
  const { t } = useTranslation();
  const el = useRef<HTMLDivElement>(null);
  const handle = useRef<MapHandle | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'paused'>('loading');
  const domesticMap = useDomesticMap();
  const domestic = isDomesticTrip(trip);
  // 국내 지도가 "매번 묻기"면 고를 때까지 지도를 불러오지 않는다 (무료 사용량 절약)
  const asking = domestic && domesticMap === null;
  const chosen = chooseProvider(domestic, domesticMap ?? 'naver');
  // 고른 지도가 무료 사용량으로 멈췄거나 못 불러오면 무료 지도(MapLibre + OpenFreeMap)로 (docs/23 §4)
  const [fallback, setFallback] = useState(false);
  const provider: ActiveMapId | null = asking ? null : fallback ? 'osm' : (chosen ?? 'osm');
  const online = typeof navigator === 'undefined' || navigator.onLine;
  const [hintDone, setHintDone] = useState(hintSeen);

  // Google 약관: Google에서 받은 좌표는 Google 지도에만 (docs/10 §2.1)
  const visible = useMemo(
    () =>
      items.filter(
        (i) =>
          i.date &&
          i.place?.coords &&
          !(provider !== 'google' && i.place.coordsSource === 'google'),
      ),
    [items, provider],
  );
  const hiddenGoogle =
    provider !== 'google' &&
    items.some((i) => i.date && i.place?.coords && i.place.coordsSource === 'google');

  // 처음 가운데 = 첫 목적지 (없으면 서울). 숫자로 비교한다 — 여행 정보가 다시 읽히면(메모·플랜 저장 등)
  // 배열이 새로 와도 지도를 다시 만들지 않게 (지도 불러오기는 무료 사용량에 들어간다)
  const startAt = trip.destinations.find((d) => d.coords)?.coords;
  const centerLat = startAt?.lat ?? 37.5665;
  const centerLng = startAt?.lng ?? 126.978;

  // 지도 만들기 (제공자·처음 가운데가 바뀔 때만)
  useEffect(() => {
    if (!provider || !online || !el.current) return;
    let alive = true;
    const center: LatLng = { lat: centerLat, lng: centerLng };
    const target = el.current;
    // Google 지도는 유료 가능 API — 관리자가 멈췄거나 이번 달 상한이면 열지 않는다 (API 사용량)
    setStatus('loading');
    void mapAllowed(provider).then((ok) => {
      if (!alive) return;
      if (!ok) return provider === 'osm' ? setStatus('paused') : setFallback(true);
      mountMap(provider, target, { center, zoom: 12 }).then(
        (h) => {
          if (!alive) return h.destroy();
          handle.current = h;
          setStatus('ready');
          reportMapLoad(provider);
        },
        () => {
          if (!alive) return;
          if (provider === 'osm') setStatus('error');
          else setFallback(true);
        },
      );
    });
    return () => {
      alive = false;
      handle.current?.destroy();
      handle.current = null;
    };
  }, [provider, online, centerLat, centerLng]);

  // 화면이 다시 그려질 때마다 바뀌는 함수·배열 대신, 실제 장소가 바뀔 때만 핀을 다시 그린다
  // 핀 번호 = 아래 일정 목록의 번호 (사용자 제보 2026-11-25): 좌표 없는 일정(예약에서 온 액티비티·메모 등)도
  // 그날 순서에 세고 번호만 건너뛴다 — 1·2·3·5번이 지도에 4번으로 당겨지지 않게
  const numberOf = useMemo(() => {
    const byDay = new Map<LocalDate, ItineraryItem[]>();
    for (const i of items) if (i.date) byDay.set(i.date, [...(byDay.get(i.date) ?? []), i]);
    const out = new Map<string, number>();
    for (const list of byDay.values())
      [...list]
        .sort((a, b) => compareKeys(a.order, b.order))
        .forEach((i, n) => out.set(i.id, n + 1));
    return out;
  }, [items]);
  const lodgingPins = provider === 'google' || domestic ? lodgings : [];
  const latest = useRef({ visible, dayIndexOf, onSelect, numberOf, lodgingPins, exitOf });
  useEffect(() => {
    latest.current = { visible, dayIndexOf, onSelect, numberOf, lodgingPins, exitOf };
  });
  const signature =
    visible
      .map(
        (i) =>
          `${i.id}:${i.date}:${i.order}:${numberOf.get(i.id)}:${i.place?.coords?.lat},${i.place?.coords?.lng}:${exitOf(i)?.coords.lat},${exitOf(i)?.coords.lng}`,
      )
      .join('|') +
    `#${lodgingPins.map((l) => `${l.id}:${l.position.lat},${l.position.lng}`).join('|')}`;

  // 핀·순서선 (장소·순서가 바뀔 때)
  useEffect(() => {
    const h = handle.current;
    if (!h || status !== 'ready') return;
    const { visible, dayIndexOf, numberOf, lodgingPins, exitOf } = latest.current;
    const byDay = new Map<LocalDate, ItineraryItem[]>();
    for (const i of visible) byDay.set(i.date!, [...(byDay.get(i.date!) ?? []), i]);
    const markers: MapMarker[] = [];
    const paths: { color: string; points: LatLng[] }[] = [];
    for (const [date, list] of byDay) {
      const color = dayHex(dayIndexOf(date));
      const ink = pinInk(dayIndexOf(date));
      const sorted = [...list].sort((a, b) => compareKeys(a.order, b.order));
      sorted.forEach((i, n) =>
        markers.push({
          id: i.id,
          position: i.place!.coords!,
          label: String(numberOf.get(i.id) ?? n + 1),
          color,
          ink,
          title: i.title,
        }),
      );
      // 도착역: 번호 없는 작은 핀 + 순서선이 지나감
      for (const i of sorted) {
        const exit = exitOf(i);
        if (exit)
          markers.push({
            id: `exit:${i.id}`,
            position: exit.coords,
            label: '',
            color,
            ink,
            title: exit.name ?? i.title,
          });
      }
      paths.push({
        color,
        points: sorted.flatMap((i) => {
          const exit = exitOf(i)?.coords;
          return exit ? [i.place!.coords!, exit] : [i.place!.coords!];
        }),
      });
    }
    // 숙소 핀: 번호 없이 침대 그림 (진한 회색 — 일차 색과 겹치지 않게)
    for (const l of lodgingPins)
      markers.push({
        id: `lodging:${l.id}`,
        position: l.position,
        label: '',
        color: '#4e5968',
        title: l.title,
        shape: 'lodging',
      });
    h.setMarkers(markers);
    h.drawPaths(paths);
    h.fitBounds([
      ...fitPoints(visible).map((i) => i.place!.coords!),
      ...lodgingPins.map((l) => l.position),
    ]);
    // 누른 순간의 onSelect로 — 작게·크게 보기마다 하는 일이 다른데, 핀은 크기가 바뀌어도 다시 그리지 않는다
    h.onMarkerClick((id) => {
      const now = latest.current;
      const item = now.visible.find((i) => i.id === id);
      if (item) now.onSelect(item);
    });
  }, [signature, status]);

  const showHint = status === 'ready' && visible.length === 0 && !hintDone;
  // 처음 보여 준 순간 "봤음"으로 남기고, 잠시 뒤 사라진다
  useEffect(() => {
    if (!showHint) return;
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      // 저장 못 해도 이번에는 잠시 뒤 사라진다
    }
    const timer = setTimeout(() => setHintDone(true), HINT_MS);
    return () => clearTimeout(timer);
  }, [showHint]);

  // 상자 크기가 바뀌면(작게·크게·전체) 지도를 다시 그리고 핀이 모두 보이게
  useEffect(() => {
    const h = handle.current;
    if (!h || status !== 'ready') return;
    const id = requestAnimationFrame(() => {
      h.resize();
      if (!focus?.place?.coords)
        h.fitBounds(fitPoints(latest.current.visible).map((i) => i.place!.coords!));
    });
    return () => cancelAnimationFrame(id);
    // focus는 아래 효과가 맡는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, status]);

  // 높이 전환 애니메이션 중에는 위에서 잰 크기가 틀리다 → 상자 크기가 실제로 바뀔 때마다 다시 그린다
  const focusRef = useRef(focus);
  useEffect(() => {
    focusRef.current = focus;
  });
  useEffect(() => {
    const box = el.current?.parentElement;
    const h = handle.current;
    if (!box || !h || status !== 'ready' || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      h.resize();
      if (!focusRef.current?.place?.coords)
        h.fitBounds(fitPoints(latest.current.visible).map((i) => i.place!.coords!));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [status]);

  // 크게 보기에서 일정을 넘기면 그 핀으로
  const focusCoords = focus?.place?.coords;
  useEffect(() => {
    if (focusCoords && status === 'ready') handle.current?.panTo(focusCoords);
  }, [focusCoords?.lat, focusCoords?.lng, status]); // eslint-disable-line react-hooks/exhaustive-deps

  // 꾹 누르기 → 전체 화면. 지도를 끌거나 손을 떼면 취소. 지도 안의 손가락 처리보다 먼저 보도록 capture 단계에서
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  // 꾹 누른 뒤 손을 떼면 따라오는 click은 "크게 보기"로 받지 않는다
  const longPressed = useRef(false);
  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  const pressHandlers = onSizeChange
    ? {
        onPointerDownCapture: (e: React.PointerEvent) => {
          longPressed.current = false;
          if (size === 'full') return;
          cancelPress();
          press.current = {
            x: e.clientX,
            y: e.clientY,
            timer: window.setTimeout(() => {
              press.current = null;
              longPressed.current = true;
              onSizeChange('full');
            }, LONG_PRESS_MS),
          };
        },
        onPointerMoveCapture: (e: React.PointerEvent) => {
          const p = press.current;
          if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > LONG_PRESS_MOVE) cancelPress();
        },
        onPointerUpCapture: cancelPress,
        onPointerCancelCapture: cancelPress,
        // 휴대폰에서 꾹 누르면 뜨는 메뉴 대신
        onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
      }
    : {};
  useEffect(() => cancelPress, []);

  const message = !online
    ? t('map.offline')
    : status === 'error'
      ? t('map.error')
      : status === 'paused'
        ? t('map.paused')
        : showHint
          ? t('map.noPlaces')
          : null;

  return (
    <div
      {...pressHandlers}
      className={cn(
        'overflow-hidden bg-bg-subtle',
        size === 'full'
          ? 'fixed inset-0 z-50'
          : cn(
              'relative rounded-card border border-line transition-[height] duration-200',
              // 크게 볼 때도 지도가 위에 고정되므로 아래 일정 카드가 화면에 들어오게 (2026-10-26)
              size === 'large' ? 'h-[45dvh]' : 'h-60',
            ),
      )}
      {...(size === 'full'
        ? { role: 'dialog', 'aria-modal': true, 'aria-label': t('map.fullTitle') }
        : {})}
    >
      <div
        ref={el}
        className="absolute inset-0 size-full"
        aria-label={t('map.label')}
        role="region"
      />
      {asking && online && <DomesticMapChoice />}
      {/* 작은 지도: 누르면 크게 (지도를 바로 움직이지 않고, 크게 본 뒤 움직인다) */}
      {size === 'small' && onSizeChange && status === 'ready' && (
        <button
          type="button"
          onClick={() => {
            if (longPressed.current) longPressed.current = false;
            else onSizeChange('large');
          }}
          aria-label={t('map.expand')}
          className="absolute inset-0 z-[1] cursor-zoom-in"
        />
      )}
      {size === 'large' && onSizeChange && (
        <button
          type="button"
          onClick={() => onSizeChange('small')}
          className="absolute top-2 right-2 z-[1] flex h-9 items-center gap-1 rounded-full bg-surface/95 px-3 text-caption font-semibold shadow"
        >
          <Minimize2 aria-hidden="true" className="size-4" />
          {t('map.shrink')}
        </button>
      )}
      {size === 'full' && onSizeChange && (
        <IconButton
          label={t('map.closeFull')}
          icon={<X />}
          onClick={() => onSizeChange('large')}
          className="absolute top-[calc(var(--safe-top)+8px)] right-[calc(env(safe-area-inset-right)+8px)] z-[1] bg-surface/95 shadow"
        />
      )}
      {message && (
        <div className="absolute inset-x-3 bottom-3 z-[1] flex flex-col items-center gap-1.5 rounded-btn bg-surface/95 px-3 py-2 text-center text-caption whitespace-pre-line text-fg-sub shadow">
          {!online ? <OfflineNote text={message} /> : message}
          {/* 무료 사용량으로 멈췄으면 지도 서비스에서 직접 (사용자 요청 2026-10-25) */}
          {status === 'paused' && (
            <FallbackLinks
              links={placeSearchLinks(
                trip.destinations[0]?.name ?? trip.title,
                isDomesticTrip(trip),
              )}
            />
          )}
        </div>
      )}
      {/* 무료 지도로 바꿨을 때: Google에서 찾은 장소는 약관상 이 지도에 못 올린다 */}
      {provider === 'osm' && status === 'ready' && (
        <p className="pointer-events-none absolute top-2 right-12 left-2 z-[1] rounded-btn bg-surface/90 px-2 py-1 text-micro whitespace-pre-line text-fg-sub">
          {hiddenGoogle ? t('map.osmHidden') : t('map.osm')}
        </p>
      )}
      {size !== 'full' && onSizeChange && status === 'ready' && !message && (
        <p className="pointer-events-none absolute right-2 bottom-2 z-[1] rounded-full bg-surface/90 px-2 py-0.5 text-micro text-fg-muted">
          {t('map.longPressHint')}
        </p>
      )}
    </div>
  );
}
