import { getTripDays, getTripStatus, todayIn, type Trip } from '@trippocket/shared';
import { Clapperboard, ImageDown, Play } from 'lucide-react';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { useTripItems } from '../../data/hooks';
import { markTripSaved } from '../../data/photoSaved';
import { replaySoFar, replayStops } from '../../domain/routeReplay';
import { timeIn } from '../../shared/hooks/useMinuteClock';
import { useTranslation } from '../../i18n';
import { Button, toast } from '../../shared/ui';
import { ReplayPlayer, type ReplayRecorder } from './ReplayPlayer';
import { RouteReplayCanvas } from './RouteReplayCanvas';
import { framedCanvas, framedStream } from './replayFrame';

const RouteReplaySample = lazy(() =>
  import('./RouteReplaySample').then((m) => ({ default: m.RouteReplaySample })),
);

/**
 * 실험실 "여행 경로 다시 보기" (routeReplay, 2026-12-22 → 2026-12-23 지도 위 재생):
 * 기록 탭 다녀온 여행 카드를 펼쳐 [재생]하면 (2026-12-23 여행 카드 안으로) 도시 지도 위에서 동선·사진·그때 날씨를 순서대로.
 * 지도는 누를 때만 불러오고, 못 불러오면 지도 없는 그림으로. 이미지·동영상(되는 브라우저만) 저장
 */
export function RouteReplay({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  return (
    <section aria-label={t('routeReplay.title')} className="flex flex-col gap-1.5">
      <h3 className="text-body-2 font-semibold">{t('routeReplay.title')}</h3>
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
  // 여행 중이면 지금까지 지난 일정만 (열 때의 시각 기준)
  const [at] = useState(() => {
    const today = todayIn(trip.timezone);
    return getTripStatus(trip.startDate, trip.endDate, today) === 'ongoing'
      ? { today, now: timeIn(trip.timezone, new Date()) ?? '00:00' }
      : null;
  });
  const stops = useMemo(
    () => (items ? replayStops(at ? replaySoFar(items, at.today, at.now) : items, dates) : []),
    [items, dates, at],
  );
  const [mode, setMode] = useState<'preview' | 'map' | 'fallback'>('preview');
  const [sample, setSample] = useState(false);
  const [run, setRun] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [recorder, setRecorder] = useState<ReplayRecorder | null>(null);

  if (!items) return null;
  // 그릴 동선이 없으면 예시 여행으로 어떻게 보이는지 (2026-12-24, 실험실 샘플을 옮김)
  if (stops.length < 2)
    return sample ? (
      <Suspense
        fallback={<p className="text-caption text-fg-muted">{t('routeReplay.loadingMap')}</p>}
      >
        <RouteReplaySample />
      </Suspense>
    ) : (
      <div className="flex items-center justify-between gap-2">
        <p className="text-caption text-fg-muted">{t('routeReplay.none')}</p>
        <Button
          variant="ghost"
          size="sm"
          leading={<Play aria-hidden="true" className="size-4" />}
          onClick={() => setSample(true)}
        >
          {t('routeReplay.samplePlay')}
        </Button>
      </div>
    );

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
    // 지도 그림은 아래에 여행 이름·지도 출처 띠를 붙인다
    const out = mode === 'map' && canvas ? framedCanvas(canvas, trip.title) : canvas;
    out?.toBlob(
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
    let frame: { stop: () => void } | null = null;
    const chunks: Blob[] = [];
    setRecorder({
      start: (canvas) => {
        // 지도 위에 여행 이름·지도 출처 띠를 얹어 녹화 (2026-12-23)
        const f = framedStream(canvas, trip.title);
        frame = f;
        rec = new MediaRecorder(f.canvas.captureStream(30), { mimeType: mime });
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          frame?.stop();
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
