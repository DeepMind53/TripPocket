import { ExternalLink, MapPinned } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { labInfoApi, type NearPick } from '../../data/api/labInfo';
import { withoutSelf } from '../../domain/nearPicks';
import { useSettings } from '../../data/settingsStore';
import { useTranslation } from '../../i18n';
import { Button } from '../../shared/ui';

const GROUPS = ['spot', 'food', 'culture'] as const;

/**
 * 근처 추천 (설정 "근처 추천", 2026-12-15 사용자 요청으로 하나로 합침 — 근처 가고 싶은 곳·관광공사·위키백과):
 * 일정 상세에 1km 안 가고 싶은 곳(기기 안 데이터)은 바로, [근처 추천 보기]를 누를 때만 장소 좌표(약 100m)를 서버로.
 * 국내는 관광공사 관광지·맛집·문화시설(누르면 지도), 해외는 위키백과 문서(누르면 문서)
 */
export function NearPicks({
  countryCode,
  coords,
  placeName,
  wishes = [],
  onOpen,
  aside,
}: {
  countryCode: string | undefined;
  coords: { lat: number; lng: number } | undefined;
  placeName: string;
  /** 1km 안 날짜 없는 가고 싶은 곳 (가까운 순) */
  wishes?: readonly NearPick[];
  /** 가고 싶은 곳·관광공사 장소를 지도에서 열기 */
  onOpen: (pick: NearPick) => void;
  /** [근처 추천 보기] 오른쪽에 둘 것 (예약 완료 체크, 2026-12-21) — 근처 추천이 꺼져 있어도 보인다 */
  aside?: ReactNode;
}) {
  const { t } = useTranslation();
  const domestic = countryCode === 'KR';
  const on = useSettings((s) => s.nearbyWish) && !!countryCode;
  const [state, setState] = useState<NearPick[] | 'busy' | 'failed' | undefined>(undefined);
  if (!on || !coords) return aside ? <div className="flex">{aside}</div> : null;
  const wishList = wishes.length ? (
    <div className="flex flex-col gap-0.5 rounded-btn bg-primary-weak px-3 py-2 text-caption">
      <span className="font-semibold text-primary">{t('labNear.kind.wish')}</span>
      <ul className="flex flex-col">
        {wishes.map((p) => (
          <li key={`${p.title}-${p.meters}`}>
            <button
              type="button"
              onClick={() => onOpen(p)}
              className="flex min-h-11 w-full items-center text-left text-body-2 text-fg"
            >
              {p.title}
              <span className="tabular ml-1.5 text-caption text-fg-muted">
                {t('labNear.meters', { m: p.meters })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  ) : null;
  const load = () => {
    setState('busy');
    void (domestic ? labInfoApi.tourNear(coords) : labInfoApi.wikiNear(coords)).then((r) =>
      setState(r === undefined ? 'failed' : withoutSelf(r, placeName)),
    );
  };
  if (state === undefined || state === 'busy')
    return (
      <>
        {wishList}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            loading={state === 'busy'}
            leading={<MapPinned aria-hidden="true" className="size-4" />}
            onClick={load}
          >
            {t('labNear.button')}
          </Button>
          {aside}
        </div>
      </>
    );
  return (
    <>
      {wishList}
      {aside && <div className="flex">{aside}</div>}
      <section
        aria-label={t('labNear.title')}
        className="flex flex-col gap-2 rounded-btn bg-bg-subtle px-3 py-2 text-caption"
      >
        {state === 'failed' ? (
          <span className="text-fg-sub">{t('labNear.failed')}</span>
        ) : state.length === 0 ? (
          <span className="text-fg-sub">{t('labNear.none')}</span>
        ) : domestic ? (
          <>
            {GROUPS.map((g) => {
              const list = state.filter((p) => p.kind === g);
              return list.length ? (
                <div key={g} className="flex flex-col gap-0.5">
                  <span className="font-semibold text-fg">{t(`labNear.kind.${g}`)}</span>
                  <ul className="flex flex-col">
                    {list.map((p) => (
                      <li key={`${p.title}-${p.meters}`}>
                        <button
                          type="button"
                          onClick={() => onOpen(p)}
                          className="flex min-h-11 w-full flex-col justify-center text-left"
                        >
                          <span className="text-body-2 text-fg">
                            {p.title}
                            <span className="tabular ml-1.5 text-caption text-fg-muted">
                              {t('labNear.meters', { m: p.meters })}
                            </span>
                          </span>
                          {p.address && (
                            <span className="truncate text-caption text-fg-muted">{p.address}</span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })}
            <span className="text-micro text-fg-muted">{t('labNear.sourceKto')}</span>
          </>
        ) : (
          <>
            <ul className="flex flex-col">
              {state.map((p) => (
                <li key={`${p.title}-${p.meters}`}>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 items-center gap-1.5 text-body-2 text-fg"
                  >
                    <span className="min-w-0 truncate">{p.title}</span>
                    <span className="tabular shrink-0 text-caption text-fg-muted">
                      {t('labNear.meters', { m: p.meters })}
                    </span>
                    <ExternalLink aria-hidden="true" className="size-3.5 shrink-0 text-fg-muted" />
                  </a>
                </li>
              ))}
            </ul>
            <span className="text-micro text-fg-muted">{t('labNear.sourceWiki')}</span>
          </>
        )}
      </section>
    </>
  );
}
