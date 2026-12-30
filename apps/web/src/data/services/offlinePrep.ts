import { phraseLangFor, type Trip } from '@trippocket/shared';
import { downloadPhraseAudio } from '../phraseAudioCache';
import { attachmentRepo } from '../repositories/attachmentRepo';
import { getFx } from './fxService';
import { getForecast } from './travelInfo';

/**
 * 출발 전 오프라인 준비 한 번에 (실험실 "오프라인 준비", docs/35 B1): 예약 문서(일행이 올린 것 포함) → 회화 소리 → 날씨 → 환율.
 * 하나가 실패해도 나머지는 받는다. 마친 시각은 이 기기에 여행마다 기억한다
 */
export type PrepStep = 'docs' | 'audio' | 'weather' | 'fx';

const KEY = (tripId: string) => `tp-offline-prep:${tripId}`;

export function lastPrepAt(tripId: string): string | null {
  try {
    return localStorage.getItem(KEY(tripId));
  } catch {
    return null;
  }
}

/** 받을 단계 (국내 여행은 회화·환율이 없다) */
export function prepSteps(trip: Pick<Trip, 'destinations'>): PrepStep[] {
  const foreign = trip.destinations.some((d) => d.countryCode && d.countryCode !== 'KR');
  return foreign ? ['docs', 'audio', 'weather', 'fx'] : ['docs', 'weather'];
}

export async function runOfflinePrep(
  trip: Pick<Trip, 'id' | 'endDate' | 'timezone' | 'destinations'>,
  onStep: (done: number, total: number) => void,
): Promise<{ ok: boolean; docs: number }> {
  const steps = prepSteps(trip);
  let ok = true;
  let done = 0;
  onStep(0, steps.length);
  for (const step of steps) {
    try {
      // 아래 셋은 실패해도 예외 없이 끝난다 — 정말 받았는지 확인해야 "준비 완료"가 사실이 된다
      if (step === 'docs') {
        await attachmentRepo.syncTrip(trip, { force: true });
        if ((await attachmentRepo.countMissing(trip)) !== 0) ok = false;
      }
      if (step === 'audio') {
        const langs = [
          ...new Set(
            trip.destinations
              .map((d) => phraseLangFor(d.countryCode)?.code)
              .filter((c): c is string => c !== undefined),
          ),
        ];
        if (langs.length) {
          const st = await downloadPhraseAudio(langs);
          if (st.have < st.total) ok = false;
        }
      }
      if (step === 'weather') {
        const at = trip.destinations.find((d) => d.coords)?.coords;
        if (at && !Object.keys(await getForecast(at.lat, at.lng, trip.timezone)).length) ok = false;
      }
      if (step === 'fx' && !(await getFx({ force: true }))) ok = false;
    } catch {
      ok = false;
    }
    onStep(++done, steps.length);
  }
  const docs = (await attachmentRepo.listByTrip(trip.id).catch(() => [])).length;
  if (ok)
    try {
      localStorage.setItem(KEY(trip.id), new Date().toISOString());
    } catch {
      // 못 적으면 다음에 카드가 다시 보일 뿐
    }
  return { ok, docs };
}
