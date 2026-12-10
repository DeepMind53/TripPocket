import { todayIn, type Coords } from '@trippocket/shared';
import { MapPin, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { findPlace } from '../../data/api/places';
import { useTrips } from '../../data/hooks';
import { useLab } from '../../data/labsStore';
import { savedPlaceRepo, SavedLimitError } from '../../data/repositories/savedPlaceRepo';
import { parseShared } from '../../domain/labIdeas';
import { useTranslation } from '../../i18n';
import { Button, Chip, toast, TopBar } from '../../shared/ui';
import { SAVED_PLACES_MAX } from '@trippocket/shared';
import { countryName } from '../common/countryName';

/**
 * 실험실 "공유로 장소 저장" (2026-12-11): 다른 앱 [공유] → 트립포켓 (manifest share_target, GET /share?title&text&url).
 * 지도 링크면 좌표를 꺼내고, 아니면 이름으로 한 번 찾는다(누를 때만). 나라는 내 여행 목적지에서 고른다 — 일정 추가의 저장 장소는 나라별
 */
export function SharePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const on = useLab('shareToSaved');
  const [params] = useSearchParams();
  const shared = parseShared({
    title: params.get('title'),
    text: params.get('text'),
    url: params.get('url'),
  });
  const [name, setName] = useState(shared.name);
  const [coords, setCoords] = useState<Coords | undefined>(shared.coords);
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const trips = useTrips();
  const today = todayIn('Asia/Seoul');
  // 다가오는·진행 중인 여행 나라 먼저
  const countries = [
    ...new Set(
      [...(trips ?? [])]
        .sort((a, b) => {
          const pa = a.endDate >= today ? 0 : 1;
          const pb = b.endDate >= today ? 0 : 1;
          return pa - pb || a.startDate.localeCompare(b.startDate);
        })
        .flatMap((x) => x.destinations.flatMap((d) => (d.countryCode ? [d.countryCode] : []))),
    ),
  ].slice(0, 8);
  const [country, setCountry] = useState<string | null | undefined>(undefined);
  const chosen = country === undefined ? (countries[0] ?? null) : country;

  return (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      <TopBar title={t('idea.shareTitle')} backTo="/saved" />
      <div className="flex flex-col gap-4 px-5 pt-2">
        {!on ? (
          <p className="rounded-card border border-line px-4 py-6 text-center text-body-2 whitespace-pre-line text-fg-muted">
            {t('idea.shareOff')}{' '}
            <Link to="/labs" className="text-primary underline">
              {t('labs.title')}
            </Link>
          </p>
        ) : !shared.name && !shared.coords ? (
          <p className="text-center text-body-2 text-fg-muted">{t('idea.shareEmpty')}</p>
        ) : (
          <>
            <label className="flex flex-col gap-1.5">
              <span className="text-caption text-fg-sub">{t('idea.shareName')}</span>
              <input
                value={name}
                maxLength={100}
                onChange={(e) => setName(e.target.value)}
                className="h-12 rounded-btn border border-line bg-surface px-3 text-body-1"
              />
            </label>
            {coords ? (
              <p className="flex items-center gap-1.5 text-caption text-primary">
                <MapPin aria-hidden="true" className="size-4" />
                {address || t('idea.shareFound')}
              </p>
            ) : (
              <Button
                variant="secondary"
                loading={busy}
                disabled={!name.trim()}
                leading={<Search aria-hidden="true" className="size-4" />}
                onClick={() => {
                  setBusy(true);
                  void findPlace(name, undefined, chosen === 'KR' ? 'domestic' : 'overseas')
                    .catch(() => null)
                    .then((p) => {
                      if (p?.coords && p.source !== 'google') {
                        setCoords(p.coords);
                        setAddress(p.address);
                      } else toast(t('idea.shareNotFound'));
                    })
                    .finally(() => setBusy(false));
                }}
              >
                {t('idea.shareSearch')}
              </Button>
            )}
            {countries.length > 0 && (
              <fieldset className="flex flex-col gap-1.5">
                <legend className="text-caption text-fg-sub">{t('idea.shareCountry')}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {countries.map((c) => (
                    <Chip key={c} selected={chosen === c} onClick={() => setCountry(c)}>
                      {countryName(c)}
                    </Chip>
                  ))}
                  <Chip selected={chosen === null} onClick={() => setCountry(null)}>
                    {t('idea.shareNoCountry')}
                  </Chip>
                </div>
              </fieldset>
            )}
            <Button
              fullWidth
              disabled={!name.trim()}
              onClick={() => {
                void savedPlaceRepo
                  .create({
                    name: name.trim(),
                    kind: 'place',
                    ...(address ? { address } : {}),
                    ...(coords ? { coords, coordsSource: 'user' as const } : {}),
                    ...(chosen ? { countryCode: chosen } : {}),
                    ...(shared.link ? { memo: shared.link.slice(0, 2000) } : {}),
                  })
                  .then(() => {
                    toast(t('idea.shareSaved'));
                    void navigate('/saved', { replace: true });
                  })
                  .catch((e: unknown) =>
                    toast(
                      e instanceof SavedLimitError
                        ? t('saved.limit', { max: SAVED_PLACES_MAX })
                        : t('places.saveFailed'),
                    ),
                  );
              }}
            >
              {t('idea.shareSave')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
