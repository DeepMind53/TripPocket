import { InlineIcon } from '../../shared/ui/InlineIcon';
import {
  todayIn,
  type AiCategory,
  type CategoryResult,
  type PlaceSummary,
  type Recommendation,
  inKorea,
} from '@trippocket/shared';
import { attachFallback } from '../../data/limitNotice';
import { recommendLinks, type FallbackLink } from '../../shared/lib/fallbackLinks';
import { FallbackLinks } from '../common/FallbackLinks';
import { KeywordPicks, type KeywordPick } from './KeywordPicks';
import { Bed, ChevronDown, Heart, MapPin, Plus, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useRevealOn } from '../../shared/hooks/useRevealOn';
import { useSearchParams } from 'react-router';
import { api } from '../../data/api/client';
import { useAuth } from '../../data/authStore';
import { useSettings } from '../../data/settingsStore';
import { useLab } from '../../data/labsStore';
import { countUse } from '../../shared/lib/usageCount';
import { useTrip, useTripBookings } from '../../data/hooks';
import { itemRepo } from '../../data/repositories/itemRepo';
import { savedPlaceRepo } from '../../data/repositories/savedPlaceRepo';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { lodgingForNight } from '../../domain/lodging';
import { isDomesticTrip, lodgingArea } from '../../domain/tripPlace';
import { PlaceAutocomplete } from '../common/PlaceAutocomplete';
import { ServerOfflineNotice } from '../common/ServerOfflineNotice';
import { useTranslation } from '../../i18n';
import { openMapLink, placeLink } from '../../shared/lib/directions';
import { Button, Chip, IconButton, SegmentedControl, TopBar, toast } from '../../shared/ui';

/** origin: blog = 네이버 블로그(AI 정리), google = Google 장소 검색, both = 둘 다, map = 카카오 장소 검색 */
type Rec = Recommendation & { place?: PlaceSummary; origin?: 'blog' | 'google' | 'both' | 'map' };
interface Result {
  anchor: string;
  createdAt: string;
  /** engine: 정리한 AI. basic = 무료 AI가 모두 한도라 AI 없이 언급 수로. radiusKm: 이 반경 안에서 골랐다 */
  categories: Partial<
    Record<
      AiCategory,
      CategoryResult & {
        places: Rec[];
        engine?: string;
        radiusKm?: number;
        keywordPicks?: KeywordPick[];
      }
    >
  >;
  /** 직접 입력한 키워드 (custom) */
  keyword?: string;
}
const LAST_KEY = 'aiLast';
const CATS: AiCategory[] = ['food', 'cafe', 'play'];
const SHOWN: AiCategory[] = ['custom', 'food', 'cafe', 'play'];
const KEYWORD_MAX = 20;
/** 여행 화면 밖에서 열면 휴대폰 시간대로 국내/해외를 정한다 (해외에 가면 시간대가 바뀜) */
const deviceInKorea = () => Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Seoul';

/**
 * S-52 AI 추천 (docs/14 §7): 기준 위치(가까운 역·숙소·직접 입력) + 카테고리 → 블로그 최근 언급 많은 곳.
 * 근거(원문 링크·언급 수·기간)를 항상 보여 주고, 마지막 결과는 기기에 남겨 오프라인에서도 본다
 */
export function AiPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const tripId = params.get('trip') ?? '';
  const trip = useTrip(tripId);
  const bookings = useTripBookings(tripId) ?? [];
  const loggedIn = useAuth((s) => s.status === 'user');
  // 숙소가 여러 곳이면 하나를 골라 조회 (사용자 요청 2026-10-27). 기본은 오늘 밤 숙소, 없으면 첫 숙소
  const lodgings = bookings.filter((b) => b.kind === 'lodging' && !b.deletedAt);
  const tonight = trip ? lodgingForNight(bookings, todayIn(trip.timezone))?.booking : undefined;
  const [lodgingId, setLodgingId] = useState<string | null>(null);
  const lodging = lodgings.find((b) => b.id === lodgingId) ?? tonight ?? lodgings[0] ?? undefined;
  // 설정 "AI 추천 기본값": 기준 위치·카테고리
  const [mode, setMode] = useState<'coords' | 'lodging' | 'text'>(
    () => useSettings.getState().aiAnchor,
  );
  const [text, setText] = useState('');
  // 드롭다운에서 고른 장소 (이름을 고치면 다시 직접 입력으로)
  const [picked, setPicked] = useState<PlaceSummary | null>(null);
  const [cats, setCats] = useState<AiCategory[]>(() => [...useSettings.getState().aiCats]);
  const [keywordOpen, setKeywordOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [busy, setBusy] = useState(false);
  const quality = useLab('aiQuality');
  // 한도로 막히면 직접 볼 곳 (네이버 블로그·지도)
  const [limitLinks, setLimitLinks] = useState<FallbackLink[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  // [추천 받기] 결과가 나오면 결과로 (2026-12-03) — 지난 결과를 불러올 때는 움직이지 않는다
  const [runs, setRuns] = useState(0);
  const resultsRef = useRef<HTMLElement>(null);
  const limitRef = useRef<HTMLDivElement>(null);
  useRevealOn(resultsRef, runs);
  useRevealOn(limitRef, limitLinks.length);
  // 지역 검색·추천 기준: 여행 화면에서 열면 그 여행 나라, 아니면 지금 있는 곳(휴대폰 시간대)
  // 국내 = 네이버·카카오, 해외 = Google
  const domestic = trip ? isDomesticTrip(trip) : deviceInKorea();

  useEffect(() => {
    void settingsRepo
      .get<Result | null>(LAST_KEY, null)
      .then((r) => r && setResult((cur) => cur ?? r));
  }, []);

  /** 기준점 + 국내 여부 (현재 위치면 그 위치가 국내인지로) */
  async function anchor(): Promise<{ anchor: object; domestic: boolean }> {
    if (mode === 'lodging' && lodging) {
      const address = lodging.details?.address;
      return {
        anchor: {
          type: 'lodging',
          name: lodging.title,
          ...(address ? { address } : {}),
          ...(trip ? lodgingArea(trip, address) : {}),
        },
        domestic,
      };
    }
    if (mode === 'coords') {
      const pos = await new Promise<GeolocationPosition>((ok, fail) =>
        navigator.geolocation.getCurrentPosition(ok, fail, { timeout: 10_000 }),
      );
      // 기기에서 약 100m 단위로 줄여 보낸다 — 서버는 역 이름·거리 계산에만 쓰고 버린다
      const r = (n: number) => Math.round(n * 1000) / 1000;
      const lat = r(pos.coords.latitude);
      const lng = r(pos.coords.longitude);
      return { anchor: { type: 'coords', lat, lng }, domestic: inKorea({ lat, lng }) };
    }
    if (picked?.coords && picked.name === text.trim())
      return {
        anchor: { type: 'place', name: picked.name, ...picked.coords },
        domestic: picked.source === 'google' ? false : domestic,
      };
    return { anchor: { type: 'text', name: text.trim() }, domestic };
  }

  async function run() {
    countUse(`ai.run.${mode}`);
    setBusy(true);
    try {
      const where = await anchor();
      const res = await api<Result>('/api/v1/ai/recommend', {
        method: 'POST',
        body: JSON.stringify({
          ...where,
          categories: cats,
          // 실험실 "추천 정확도 높이기" (기본 켜짐)
          ...(quality ? { quality: true } : {}),
          ...(keywordOpen && keyword.trim() ? { keyword: keyword.trim() } : {}),
        }),
      });
      if (res.ok) {
        setLimitLinks([]);
        setResult(res.data);
        setRuns((n) => n + 1);
        await settingsRepo.set(LAST_KEY, res.data);
      } else if (res.reason === 'limit') {
        // 한도 → 네이버 블로그·지도에서 직접 (사용자 요청 2026-10-25)
        const name = (where.anchor as { name?: string }).name;
        // 한도는 안내 팝업(LimitNoticeSheet)이 따로 뜨고, 같은 링크를 화면 아래에도 둔다
        const q = [
          name,
          ...cats.map((c) => (c === 'custom' ? keyword.trim() : t(`ai.cat.${c}` as 'ai.cat.food'))),
        ]
          .filter(Boolean)
          .join(' ');
        const links = recommendLinks(q, where.domestic);
        setLimitLinks(links);
        attachFallback(links);
      } else
        toast(
          t(
            res.status === 429
              ? 'ai.limit'
              : res.status === 422
                ? 'ai.noAnchor'
                : res.reason === 'offline' || res.status === 503
                  ? 'ai.unavailable'
                  : 'ai.failed',
          ),
        );
    } catch {
      // 현재 위치를 못 받은 경우만 위치 안내, 그 밖(기기 저장 실패 등)은 일반 실패
      toast(t(mode === 'coords' ? 'ai.noLocation' : 'ai.failed'));
    } finally {
      setBusy(false);
    }
  }

  if (!loggedIn)
    return (
      <div className="mx-auto min-h-dvh max-w-[560px]">
        <TopBar title={t('ai.title')} backTo="/" />
        <ServerOfflineNotice />
      </div>
    );

  const hasKeyword = keywordOpen && keyword.trim().length > 0;
  const canRun =
    (cats.length > 0 || hasKeyword) &&
    (mode !== 'text' || text.trim()) &&
    (mode !== 'lodging' || !!lodging);
  return (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      <TopBar title={t('ai.title')} backTo={tripId ? `/trips/${tripId}/plan` : '/'} />
      <div className="flex flex-col gap-3 px-5">
        <SegmentedControl
          label={t('ai.anchor')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'coords', label: t('ai.nearStation') },
            { value: 'lodging', label: t('ai.lodging') },
            { value: 'text', label: t('ai.typeIn') },
          ]}
        />
        {mode === 'text' && (
          <>
            <input
              aria-label={t('ai.anchorName')}
              placeholder={t('ai.anchorPlaceholder')}
              value={text}
              maxLength={40}
              onChange={(e) => setText(e.target.value)}
              className="h-12 rounded-btn bg-bg-subtle px-3 text-body-1"
            />
            {/* 장소 검색처럼 비슷한 곳을 아래에 (국내 = 네이버·카카오, 해외 = Google) */}
            <PlaceAutocomplete
              query={text}
              domestic={domestic}
              near={undefined}
              onPick={(p) => {
                setText(p.name);
                setPicked(p);
              }}
            />
          </>
        )}
        {mode === 'lodging' &&
          (lodgings.length > 1 ? (
            <div role="group" aria-label={t('ai.pickLodging')} className="flex flex-wrap gap-2">
              {lodgings.map((b) => (
                <Chip key={b.id} selected={b.id === lodging?.id} onClick={() => setLodgingId(b.id)}>
                  <InlineIcon icon={Bed} className="text-current" />
                  {b.title}
                </Chip>
              ))}
            </div>
          ) : (
            <p className="text-caption text-fg-sub">
              {lodging ? lodging.title : t('ai.noLodging')}
            </p>
          ))}
        <div className="flex flex-wrap gap-2">
          {CATS.map((c) => (
            <Chip
              key={c}
              selected={cats.includes(c)}
              onClick={() => setCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))}
            >
              {t(`ai.cat.${c}`)}
            </Chip>
          ))}
          <Chip
            selected={keywordOpen}
            leading={<Plus aria-hidden="true" className="size-4" />}
            onClick={() => setKeywordOpen(!keywordOpen)}
          >
            {t('ai.keyword')}
          </Chip>
        </div>
        {keywordOpen && (
          <div className="flex items-center gap-2">
            <input
              aria-label={t('ai.keywordLabel')}
              placeholder={t('ai.keywordPlaceholder')}
              value={keyword}
              maxLength={KEYWORD_MAX}
              onChange={(e) => setKeyword(e.target.value)}
              className="h-12 min-w-0 flex-1 rounded-btn bg-bg-subtle px-3 text-body-1"
            />
            <IconButton
              label={t('ai.keywordClear')}
              icon={<X />}
              onClick={() => {
                setKeyword('');
                setKeywordOpen(false);
              }}
            />
          </div>
        )}
        <Button size="lg" fullWidth loading={busy} disabled={!canRun} onClick={() => void run()}>
          <Sparkles aria-hidden="true" className="size-5" />
          {t('ai.run')}
        </Button>
        <p className="text-caption text-fg-muted">{t('ai.disclaimer')}</p>

        {limitLinks.length > 0 && (
          <div ref={limitRef} className="flex flex-col gap-1.5 rounded-card bg-bg-subtle p-3">
            <p className="text-caption text-fg-sub">{t('fallback.instead')}</p>
            <FallbackLinks links={limitLinks} />
          </div>
        )}
        {result && (
          <section
            ref={resultsRef}
            aria-label={t('ai.results')}
            className="flex flex-col gap-5 pt-2"
          >
            <p className="text-body-1 font-semibold">
              {t('ai.resultFor', { anchor: result.anchor })}
            </p>
            {SHOWN.filter((c) => result.categories[c]).map((c) => {
              const r = result.categories[c]!;
              return (
                <div key={c} className="flex flex-col gap-2">
                  <h2 className="flex items-baseline justify-between gap-2">
                    <span className="text-body-1 font-semibold">
                      {c === 'custom'
                        ? t('ai.keywordTitle', { keyword: result.keyword ?? '' })
                        : t(`ai.cat.${c}`)}
                    </span>
                    <span className="text-caption text-fg-muted">
                      {r.radiusKm !== undefined && `${t('ai.radius', { km: r.radiusKm })} · `}
                      {r.months === 1 ? t('ai.period1') : t('ai.periodWider', { n: r.months })}
                    </span>
                  </h2>
                  {r.engine === 'basic' && (
                    <p className="text-caption text-fg-muted">{t('ai.basicNote')}</p>
                  )}
                  {!r.enough && <p className="text-caption text-fg-muted">{t('ai.sparse')}</p>}
                  {r.places.length === 0 ? (
                    <p className="text-body-2 text-fg-sub">{t('ai.none')}</p>
                  ) : (
                    <ol className="flex flex-col gap-2">
                      {r.places.map((p, i) => (
                        <RecCard
                          key={p.name}
                          rec={p}
                          rank={i + 1}
                          tripId={tripId}
                          domestic={domestic}
                          byBlogger={!!r.byBlogger}
                        />
                      ))}
                    </ol>
                  )}
                  {r.keywordPicks && r.keywordPicks.length > 0 && (
                    <KeywordPicks picks={r.keywordPicks} />
                  )}
                </div>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}

function RecCard({
  rec,
  rank,
  tripId,
  domestic,
  byBlogger,
}: {
  rec: Rec;
  rank: number;
  tripId: string;
  domestic: boolean;
  /** 정확도 높이기: 언급 수가 블로거 수, 출처 안내도 넓게 */
  byBlogger: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const kind = rec.category === 'food' ? 'food' : rec.category === 'cafe' ? 'cafe' : 'place';
  const place = rec.place;
  // Google에서 찾은 곳은 Google 지도로, 아니면 국내 = 네이버·해외 = Google
  const mapApp = place?.source === 'google' ? 'google' : domestic ? 'naver' : 'google';
  const dest = {
    name: place?.name ?? rec.name,
    ...(place?.address ? { address: place.address } : {}),
    ...(place?.coords ? { coords: place.coords } : {}),
  };
  return (
    <li className="flex flex-col gap-1.5 rounded-card border border-line p-3">
      <div className="flex items-start gap-2">
        <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-primary text-micro font-semibold text-on-primary">
          {rank}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-1 font-semibold">
            {rec.name}
            {rec.adSuspect && (
              <span className="ml-1.5 rounded bg-warning/20 px-1 text-micro text-warning">
                {t('ai.adSuspect')}
              </span>
            )}
          </span>
          <span className="text-caption text-fg-sub">
            {rec.mentions > 0
              ? t(byBlogger ? 'ai.mentionsBloggers' : 'ai.mentions', {
                  n: rec.mentions,
                  date: `${rec.lastMentioned.slice(4, 6)}.${rec.lastMentioned.slice(6, 8)}`,
                })
              : t(rec.origin === 'map' ? 'ai.fromMap' : 'ai.fromGoogle')}
            {rec.origin === 'both' && ` · ${t('ai.alsoGoogle')}`}
            {!place && ` · ${t('ai.unverified')}`}
            {rec.rising && ` · ${t('ai.rising')}`}
            {rec.also?.map((a) => ` · ${t(`ai.also.${a}`)}`)}
          </span>
          {rec.cons ? (
            <>
              {rec.summary && (
                <span className="text-body-2 text-fg-sub">
                  <span className="font-medium text-fg">{t('ai.pros')}</span> {rec.summary}
                </span>
              )}
              <span className="text-body-2 text-fg-sub">
                <span className="font-medium text-fg">{t('ai.cons')}</span> {rec.cons}
              </span>
            </>
          ) : (
            rec.summary && <span className="text-body-2 text-fg-sub">{rec.summary}</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1">
        {rec.sources.length > 0 ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex flex-1 items-center gap-1 text-caption font-medium text-primary"
          >
            {t('ai.sources', { n: rec.sources.length })}
            <ChevronDown
              aria-hidden="true"
              className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </button>
        ) : (
          <span className="flex-1" />
        )}
        <IconButton
          label={t('placeSearch.openMap', { name: rec.name })}
          icon={<MapPin />}
          onClick={() => {
            countUse('ai.openMap');
            openMapLink(
              placeLink(
                mapApp,
                { ...dest, ...(place?.source === 'google' ? { googlePlaceId: place.id } : {}) },
                window.location.hostname,
              ),
            );
          }}
        />
        <IconButton
          label={t('places.save', { name: rec.name })}
          icon={<Heart />}
          onClick={() => {
            countUse('ai.save');
            void savedPlaceRepo
              .create({
                name: rec.name,
                kind,
                ...(place?.address ? { address: place.address } : {}),
                ...(place?.coords ? { coords: place.coords, coordsSource: place.source } : {}),
              })
              .then(() => toast(t('places.saved')));
          }}
        />
        {tripId && (
          <IconButton
            label={t('places.addToTrip', { name: rec.name })}
            icon={<Plus />}
            tone="tint"
            onClick={() => {
              countUse('ai.addToTrip');
              void itemRepo
                .create({
                  tripId,
                  date: null,
                  kind,
                  title: rec.name,
                  ...(place
                    ? {
                        place: {
                          name: place.name,
                          address: place.address,
                          ...(place.coords
                            ? { coords: place.coords, coordsSource: place.source }
                            : {}),
                        },
                      }
                    : {}),
                })
                .then(() => toast(t('places.added')));
            }}
          />
        )}
      </div>
      {open && (
        <ul className="flex flex-col gap-1 border-t border-line pt-2">
          {rec.sources.map((s) => (
            <li key={s.link} className="flex gap-2 text-caption">
              <span className="tabular shrink-0 text-fg-muted">
                {s.postdate.slice(4, 6)}.{s.postdate.slice(6, 8)}
              </span>
              {/* 원문은 텍스트로만 (외부 글을 HTML로 넣지 않음, docs/14 §8) */}
              <a
                href={s.link}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-primary"
              >
                {s.title}
              </a>
            </li>
          ))}
          <li className="text-micro whitespace-pre-line text-fg-muted">
            {t(byBlogger ? 'ai.sourceNoteQuality' : 'ai.sourceNote')}
          </li>
        </ul>
      )}
    </li>
  );
}
