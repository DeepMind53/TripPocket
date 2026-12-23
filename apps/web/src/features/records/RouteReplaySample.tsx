import { distanceKm, type ItemKind, type Trip } from '@trippocket/shared';
import { useState } from 'react';
import { modeFor, type ReplayStop } from '../../domain/routeReplay';
import { useTranslation } from '../../i18n';
import { ReplayPlayer } from './ReplayPlayer';

type SampleKey = 'sensoji' | 'skytree' | 'ichiran' | 'tsukiji' | 'museum' | 'ameyoko';
type Raw = [
  key: SampleKey,
  kind: ItemKind,
  lat: number,
  lng: number,
  day: number,
  time: string,
  memo?: 'sampleMemo1' | 'sampleMemo2',
];
/** 도쿄 2일 샘플 — 걷기·차·저녁(어두워짐)·날 바뀜 자막을 다 보이게 */
const RAW: Raw[] = [
  ['sensoji', 'place', 35.7148, 139.7967, 0, '10:00', 'sampleMemo1'],
  ['skytree', 'place', 35.7101, 139.8107, 0, '13:00'],
  ['ichiran', 'food', 35.6909, 139.7003, 0, '19:00'],
  ['tsukiji', 'food', 35.6655, 139.7707, 1, '08:30', 'sampleMemo2'],
  ['museum', 'place', 35.7188, 139.7765, 1, '13:00'],
  ['ameyoko', 'shopping', 35.71, 139.7745, 1, '16:00'],
];
const PHOTOS_PER = [2, 1, 3, 2, 1, 2];
const HUES = [205, 25, 330, 170, 45, 260];

/**
 * 실험실 "여행 경로 다시 보기" 샘플 재생 (2026-12-23 사용자 요청): 실제 지도 위에서
 * 그려 넣은 예시 사진으로 추억 카드가 어떻게 뜨는지 확인. 기기 사진·여행은 쓰지 않는다
 */
export function RouteReplaySample() {
  const { t } = useTranslation();
  const [trip] = useState<Trip>(() => ({
    id: 'sample-route-replay',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    title: t('sample.tokyo'),
    destinations: [],
    startDate: '2026-10-24',
    endDate: '2026-10-25',
    timezone: 'Asia/Tokyo',
    cover: {},
  }));
  const [stops] = useState<ReplayStop[]>(() =>
    RAW.map(([key, kind, lat, lng, day, time, memo], i) => {
      const prev = RAW[i - 1];
      const km = prev ? distanceKm({ lat: prev[2], lng: prev[3] }, { lat, lng }) : 0;
      return {
        id: `sample-${key}`,
        title: t(`sample.${key}`),
        lat,
        lng,
        day,
        date: day === 0 ? '2026-10-24' : '2026-10-25',
        time,
        mode: prev ? modeFor(km) : 'walk',
        km,
        kind,
        memo: memo && t(`routeReplay.${memo}`),
      };
    }),
  );
  const [photos] = useState(() => {
    const m = new Map<string, string[]>();
    stops.forEach((s, i) => {
      const urls = Array.from({ length: PHOTOS_PER[i]! }, (_, k) =>
        fakePhoto(HUES[i]! + k * 30, k),
      );
      if (urls.every(Boolean)) m.set(s.id, urls as string[]);
    });
    return m;
  });
  return (
    <div className="flex flex-col gap-2">
      <ReplayPlayer
        trip={trip}
        stops={stops}
        dates={['2026-10-24', '2026-10-25']}
        samplePhotos={photos}
        onFail={() => undefined}
      />
      <p className="text-caption text-fg-muted">{t('routeReplay.sampleNote')}</p>
    </div>
  );
}

/** 하늘·해·산·땅을 그린 작은 예시 사진 (밖에서 받지 않는다). 그림판을 못 쓰면 없음 */
function fakePhoto(hue: number, seed: number): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 120;
  c.height = 120;
  const g = c.getContext?.('2d');
  if (!g) return undefined;
  const sky = g.createLinearGradient(0, 0, 0, 120);
  sky.addColorStop(0, `hsl(${hue} 70% 72%)`);
  sky.addColorStop(1, `hsl(${hue + 40} 80% 88%)`);
  g.fillStyle = sky;
  g.fillRect(0, 0, 120, 120);
  g.fillStyle = 'hsl(48 100% 92%)';
  g.beginPath();
  g.arc(30 + seed * 30, 34, 13, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = `hsl(${hue + 180} 30% 42%)`;
  g.beginPath();
  g.moveTo(0, 95);
  g.lineTo(35, 55 + seed * 6);
  g.lineTo(65, 85);
  g.lineTo(92, 60);
  g.lineTo(120, 92);
  g.lineTo(120, 120);
  g.lineTo(0, 120);
  g.fill();
  g.fillStyle = `hsl(${hue + 200} 25% 28%)`;
  g.fillRect(0, 104, 120, 16);
  try {
    return c.toDataURL('image/jpeg', 0.8);
  } catch {
    return undefined;
  }
}
