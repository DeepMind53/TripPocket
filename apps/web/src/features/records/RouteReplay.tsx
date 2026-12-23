import { getTripDays, type Trip } from '@trippocket/shared';
import { Clapperboard, ImageDown, Play } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useTripItems } from '../../data/hooks';
import { useLab } from '../../data/labsStore';
import { markTripSaved } from '../../data/photoSaved';
import { replayStops } from '../../domain/routeReplay';
import { useTranslation } from '../../i18n';
import { Button, toast } from '../../shared/ui';
import { ReplayPlayer, type ReplayRecorder } from './ReplayPlayer';
import { RouteReplayCanvas } from './RouteReplayCanvas';

/**
 * 실험실 "여행 경로 다시 보기" (routeReplay, 2026-12-22 → 2026-12-23 지도 위 재생):
 * 기록 탭에서 다녀온 여행을 골라 [재생]하면 도시 지도 위에서 동선·사진·그때 날씨를 순서대로.
 * 지도는 누를 때만 불러오고, 못 불러오면 지도 없는 그림으로. 이미지·동영상(되는 브라우저만) 저장
 */
export function RouteReplay({ pastTrips }: { pastTrips: readonly Trip[] }) {
  const { t } = useTranslation();
  const on = useLab('routeReplay');
  const recent = [...pastTrips].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const [tripId, setTripId] = useState<string | undefined>(undefined);
  const trip = recent.find((tr) => tr.id === tripId) ?? recent[0];
  if (!on || !trip) return null;
  return (
    <section aria-label={t('routeReplay.title')} className="flex flex-col gap-2">
      <h2 className="text-body-1 font-semibold">{t('routeReplay.title')}</h2>
      {recent.length > 1 && (
        <select
          aria-label={t('routeReplay.trip')}
          value={trip.id}
          onChange={(e) => setTripId(e.target.value)}
          className="h-11 rounded-btn border border-line bg-surface px-3 text-body-2"
        >
          {recent.map((tr) => (
            <option key={tr.id} value={tr.id}>
              {`${tr.cover.emoji ?? ''} ${tr.title}`.trim()}
            </option>
          ))}
        </select>
      )}
      <ReplayStage key={trip.id} trip={trip} />
    </section>
  );
}

const canRecord = () =>
  typeof MediaRecorder !== 'undefined' &&
  typeof HTMLCanvasElement !== 'undefined' &&
  'captureStream' in HTMLCanvasElement.prototype;

function ReplayStage({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const items = useTripItems(trip.id);
  const dates = useMemo(
    () => getTripDays(trip.startDate, trip.endDate),
    [trip.startDate, trip.endDate],
  );
  const stops = useMemo(() => (items ? replayStops(items, dates) : []), [items, dates]);
  const [mode, setMode] = useState<'preview' | 'map' | 'fallback'>('preview');
  const [run, setRun] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [recorder, setRecorder] = useState<ReplayRecorder | null>(null);

  if (!items) return null;
  if (stops.length < 2)
    return <p className="text-caption text-fg-muted">{t('routeReplay.none')}</p>;

  const save = (blob: Blob, name: string, mime: string, done: string) =>
    void import('../backup/backupUtils')
      .then((m) => m.saveFile(name, blob, trip.title, mime))
      .then((ok) => {
        if (!ok) return;
        // 사진 받기 안내에서 뺀다 (2026-12-23)
        markTripSaved(trip.id);
        toast(done);
      })
      .catch(() => toast(t('common.failed')));

  const saveImage = () => {
    const canvas =
      mode === 'map'
        ? canvasRef.current
        : document.querySelector<HTMLCanvasElement>('[data-replay-canvas] canvas');
    canvas?.toBlob(
      (b) => b && save(b, 'trippocket-route.png', 'image/png', t('routeReplay.saved')),
      'image/png',
    );
  };

  const startVideo = () => {
    const mime = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) =>
      MediaRecorder.isTypeSupported(m),
    );
    if (!mime) return toast(t('routeReplay.noVideo'));
    let rec: MediaRecorder | null = null;
    const chunks: Blob[] = [];
    setRecorder({
      start: (canvas) => {
        rec = new MediaRecorder(canvas.captureStream(30), { mimeType: mime });
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          const type = mime.split(';')[0]!;
          save(
            new Blob(chunks, { type }),
            `trippocket-route.${type === 'video/mp4' ? 'mp4' : 'webm'}`,
            type,
            t('routeReplay.videoSaved'),
          );
          setRecorder(null);
        };
        rec.start();
      },
      stop: () => rec?.state === 'recording' && rec.stop(),
    });
  };

  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
      {mode === 'map' ? (
        <ReplayPlayer
          trip={trip}
          stops={stops}
          dates={dates}
          recorder={recorder}
          onReady={(c) => (canvasRef.current = c)}
          onFail={() => {
            toast(t('routeReplay.mapFailed'));
            setRecorder(null);
            setMode('fallback');
            setRun((n) => n + 1);
          }}
        />
      ) : (
        <div data-replay-canvas="" className="flex justify-center">
          <RouteReplayCanvas trip={trip} run={run} />
        </div>
      )}
      <div className="flex w-full gap-2">
        {mode !== 'map' && (
          <Button
            variant="primary"
            className="flex-1"
            leading={<Play aria-hidden="true" className="size-4" />}
            onClick={() => (navigator.onLine === false ? setRun((n) => n + 1) : setMode('map'))}
          >
            {t('routeReplay.play')}
          </Button>
        )}
        <Button
          variant="secondary"
          className="flex-1"
          leading={<ImageDown aria-hidden="true" className="size-4" />}
          onClick={saveImage}
        >
          {t('routeReplay.save')}
        </Button>
        {mode === 'map' && canRecord() && (
          <Button
            variant="secondary"
            className="flex-1"
            disabled={!!recorder}
            leading={<Clapperboard aria-hidden="true" className="size-4" />}
            onClick={startVideo}
          >
            {t('routeReplay.saveVideo')}
          </Button>
        )}
      </div>
    </div>
  );
}
