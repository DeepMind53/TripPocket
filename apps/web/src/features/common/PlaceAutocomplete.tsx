import type { PlaceReviewCounts, PlaceSummary } from '@trippocket/shared';
import { attachFallback } from '../../data/limitNotice';
import { placeSearchLinks } from '../../shared/lib/fallbackLinks';
import { FallbackLinks } from './FallbackLinks';
import { MapPin, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { placesApi, resolvePlace } from '../../data/api/places';
import { useAuth } from '../../data/authStore';
import { ServerOfflineNotice } from './ServerOfflineNotice';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { openMapLink, placeLink } from '../../shared/lib/directions';
import { BottomSheet } from '../../shared/ui';
import { PlaceReviewButton } from '../reviews/PlaceReviewButton';
import { usePlaceReviews } from '../reviews/usePlaceReviews';

const BADGE: Record<PlaceSummary['source'], { letter: string; bg: string; fg: string }> = {
  kakao: { letter: 'K', bg: '#FEE500', fg: '#191F28' },
  naver: { letter: 'N', bg: '#03C75A', fg: '#FFFFFF' },
  google: { letter: 'G', bg: '#4285F4', fg: '#FFFFFF' },
  // OpenStreetMap (Geoapify 백업)
  osm: { letter: 'O', bg: '#7EBC6F', fg: '#FFFFFF' },
};

/** 처음 보여 주는 추천 수 — 나머지는 [더보기] 창 (사용자 요청 2026-10-25) */
const SHOWN = 3;

/**
 * 이름 칸 장소 자동완성 (일정·숙소·음식점 예약, 사용자 요청 2026-10-22·25, docs/10 §4.4):
 * 입력 → (0.6초 쉬면) 비슷한 순 3개: 이름 + 아래 작은 주소 + 출처 + 오른쪽 지도 버튼, 더 있으면 [+ 더보기].
 * 로그인했을 때만 서버 검색 (비용·남용 통제), 아니면 직접 입력만.
 * 해외(Google, 유료)는 [검색]을 눌렀을 때만 — 글자마다 부르지 않게 (사용자 요청 2026-10-26). 국내(무료)는 바로 추천
 */
export function PlaceAutocomplete({
  query,
  domestic,
  near,
  onPick,
}: {
  query: string;
  domestic: boolean;
  near: { lat: number; lng: number } | undefined;
  onPick: (place: PlaceSummary) => void;
}) {
  const { t } = useTranslation();
  const loggedIn = useAuth((s) => s.status === 'user');
  const [results, setResults] = useState<PlaceSummary[]>([]);
  // 무료량이 끝나 백업으로 찾았는지 (안내 한 줄 + 출처 표기)
  const [fallback, setFallback] = useState<string | undefined>();
  const counts = usePlaceReviews(results);
  const [state, setState] = useState<'idle' | 'loading' | 'empty' | 'limit'>('idle');
  // 고른 이름 — 같은 이름으로 다시 검색하지 않게
  const [picked, setPicked] = useState('');
  // 폼 시트 위에 겹쳐 여는 창 — 주소 기록(useRouteSheet)은 시트 하나만 기억해서 폼이 닫히므로 따로
  const [moreOpen, setMoreOpen] = useState(false);
  // 해외: [검색]을 누른 검색어
  const [asked, setAsked] = useState('');
  const term = domestic ? query.trim() : asked;
  // 기준 좌표는 값으로 비교 — 부르는 쪽이 그릴 때마다 새 객체를 넘겨도 다시 검색하지 않게
  const nearLat = near?.lat;
  const nearLng = near?.lng;

  useEffect(() => {
    const q = term;
    if (!loggedIn || q.length < 2 || q === picked) return;
    let alive = true;
    const at =
      nearLat !== undefined && nearLng !== undefined ? { lat: nearLat, lng: nearLng } : undefined;
    const id = window.setTimeout(
      () => {
        setState('loading');
        void placesApi.search(q, domestic ? 'domestic' : 'overseas', at).then((r) => {
          if (!alive) return;
          if (r.ok) {
            setResults(r.data.places);
            setFallback(r.data.fallback);
            setState(r.data.places.length ? 'idle' : 'empty');
          } else {
            setResults([]);
            const limited = r.status === 429 || r.reason === 'limit';
            setState(limited ? 'limit' : 'idle');
            if (limited) attachFallback(placeSearchLinks(q, domestic));
          }
        });
      },
      domestic ? 600 : 0,
    );
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [term, loggedIn, domestic, nearLat, nearLng, picked]);

  const q = query.trim();
  // 로그인했던 기기가 서버에 닿지 않을 때 — 직접 입력은 그대로.
  // 이름을 2글자 이상 쳤을 때만 알린다 (docs/31 C5, 2026-11-25 사용자 결정)
  if (!loggedIn) return q.length >= 2 ? <ServerOfflineNotice inline /> : null;
  if (q.length < 2 || q === picked) return null;
  // 해외: 검색어가 바뀌면 [검색] 버튼부터 (지난 결과는 숨김)
  if (!domestic && q !== asked)
    return (
      <button
        type="button"
        onClick={() => {
          setResults([]);
          setState('idle');
          setAsked(q);
        }}
        className="flex min-h-11 items-center justify-center gap-1.5 rounded-btn border border-line text-caption font-medium text-primary active:bg-bg-subtle"
      >
        <Search aria-hidden="true" className="size-4" />
        {t('placeSearch.searchBtn', { q })}
      </button>
    );
  if (state === 'loading' && results.length === 0)
    return <p className="text-caption text-fg-muted">{t('placeSearch.searching')}</p>;
  if (state === 'empty')
    return <p className="text-caption text-fg-muted">{t('placeSearch.none')}</p>;
  if (state === 'limit')
    return (
      <div className="flex flex-col gap-1.5">
        <p className="text-caption text-fg-muted">{t('placeSearch.limit')}</p>
        <FallbackLinks links={placeSearchLinks(q, domestic)} />
      </div>
    );
  if (results.length === 0) return null;

  const pick = (p: PlaceSummary) => {
    setPicked(p.name);
    setResults([]);
    setMoreOpen(false);
    void runWithToast(() => resolvePlace(p), t('places.pickFailed')).then((r) => r && onPick(r));
  };
  const credit = fallback && (
    <p className="px-1 text-micro whitespace-pre-line text-fg-muted">
      {t('placeSearch.fallback')}
      {results.some((p) => p.source === 'osm') && (
        <>
          {'\n'}
          <a
            href="https://www.geoapify.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Powered by Geoapify
          </a>{' '}
          · © OpenStreetMap
        </>
      )}
    </p>
  );
  const rest = results.length - SHOWN;

  return (
    <>
      <ul
        role="listbox"
        aria-label={t('placeSearch.label')}
        className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-sm"
      >
        {results.slice(0, SHOWN).map((p) => (
          <PlaceOption
            key={`${p.source}:${p.id}`}
            place={p}
            counts={counts}
            onPick={() => pick(p)}
          />
        ))}
        {credit && <li className="py-1.5">{credit}</li>}
        {rest > 0 && (
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="flex w-full items-center justify-center gap-1 py-2.5 text-caption font-medium text-primary active:bg-bg-subtle"
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('placeSearch.more', { n: rest })}
            </button>
          </li>
        )}
      </ul>
      <BottomSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        title={t('placeSearch.moreTitle', { q })}
      >
        <ul
          role="listbox"
          aria-label={t('placeSearch.label')}
          className="flex flex-col divide-y divide-line"
        >
          {results.map((p) => (
            <PlaceOption
              key={`${p.source}:${p.id}`}
              place={p}
              counts={counts}
              onPick={() => pick(p)}
            />
          ))}
        </ul>
      </BottomSheet>
    </>
  );
}

function PlaceOption({
  place: p,
  counts,
  onPick,
}: {
  place: PlaceSummary;
  counts: PlaceReviewCounts;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const b = BADGE[p.source];
  return (
    <li className="flex flex-col">
      <span className="flex items-center">
        <button
          type="button"
          role="option"
          aria-selected={false}
          onClick={onPick}
          className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left active:bg-bg-subtle"
        >
          <span
            aria-label={t(`placeSearch.source.${p.source}`)}
            className="grid size-5 shrink-0 place-items-center rounded text-micro font-semibold"
            style={{ background: b.bg, color: b.fg }}
          >
            {b.letter}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-body-2 font-medium">{p.name}</span>
            <span className="truncate text-caption text-fg-muted">
              {[p.category, p.address].filter(Boolean).join(' · ')}
            </span>
          </span>
        </button>
        <button
          type="button"
          aria-label={t('placeSearch.openMap', { name: p.name })}
          onClick={() => {
            const app =
              p.source === 'google' || p.source === 'osm'
                ? 'google'
                : p.source === 'kakao'
                  ? 'kakao'
                  : 'naver';
            const link = placeLink(
              app,
              {
                name: p.name,
                address: p.address,
                ...(p.coords ? { coords: p.coords } : {}),
                ...(p.source === 'google' ? { googlePlaceId: p.id } : {}),
              },
              window.location.hostname,
            );
            if (p.url && !link.app) window.open(p.url, '_blank', 'noopener');
            else openMapLink(link);
          }}
          className="grid size-11 shrink-0 place-items-center text-primary"
        >
          <MapPin aria-hidden="true" className="size-5" />
        </button>
      </span>
      {/* 후기가 있는 곳만 (2026-12-28) — 이름 글자와 왼쪽을 맞춘다 */}
      <span className="flex pl-10 empty:hidden">
        <PlaceReviewButton place={p} counts={counts} />
      </span>
    </li>
  );
}
