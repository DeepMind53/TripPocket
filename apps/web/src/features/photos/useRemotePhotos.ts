import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { tripPhotosApi, type RemotePhoto } from '../../data/api/tripPhotos';
import { useAuth } from '../../data/authStore';
import { hiddenPhotos } from '../../data/photoSaved';
import { flushUnshares } from '../../data/services/photoShare';

export interface RemoteTripPhotos {
  photos: RemotePhoto[];
  keepUntil: string | null;
}

/** 받은 목록을 잠깐 기억 (메모리, 1분) — 화면을 오갈 때 다시 받지 않게 */
const memo = new Map<string, { at: number; value: RemoteTripPhotos }>();
const MEMO_MS = 60_000;

/** 바뀔 때마다 다시 받는다 (공유를 켜고 끄거나 숨긴 뒤) */
const useVersion = create<{ v: number }>(() => ({ v: 0 }));

/** 공유 사진 목록 기억을 비우고 화면을 다시 받게 한다 (공유를 켜고 끈 뒤·숨긴 뒤) */
export function forgetRemotePhotos(tripId?: string): void {
  if (tripId) memo.delete(tripId);
  else memo.clear();
  useVersion.setState((s) => ({ v: s.v + 1 }));
}

/**
 * 여행들의 멤버 공유 사진 (2026-12-23, ADR-0016): 로그인·온라인일 때만 받는다. 숨긴 사진은 뺀다.
 * version을 바꾸면 다시 받는다
 */
export function useRemotePhotos(
  tripIds: readonly string[],
  version = 0,
): ReadonlyMap<string, RemoteTripPhotos> {
  const loggedIn = useAuth((s) => s.status === 'user');
  const bump = useVersion((s) => s.v);
  const key = [...tripIds].sort().join(',');
  const [data, setData] = useState<{ key: string; map: ReadonlyMap<string, RemoteTripPhotos> }>({
    key: '',
    map: new Map(),
  });
  useEffect(() => {
    if (!loggedIn || !key || navigator.onLine === false) return;
    let alive = true;
    void (async () => {
      await flushUnshares();
      const out = new Map<string, RemoteTripPhotos>();
      for (const id of key.split(',')) {
        const m = memo.get(id);
        if (m && Date.now() - m.at < MEMO_MS) {
          out.set(id, m.value);
          continue;
        }
        const r = await tripPhotosApi.list(id);
        if (!r.ok) continue;
        memo.set(id, { at: Date.now(), value: r.data });
        out.set(id, r.data);
      }
      if (alive) setData({ key, map: out });
    })();
    return () => {
      alive = false;
    };
  }, [key, loggedIn, version, bump]);
  // 받기 전에는 기억해 둔 목록부터 (일정 상세가 열릴 때 칸이 늦게 생기지 않게 — 일정 화면이 미리 받아 둔다)
  // 같은 값이면 같은 Map — 받는 화면이 목록으로 DB를 다시 읽지 않게
  return useMemo(() => {
    const map =
      data.key === key
        ? data.map
        : new Map(
            key
              .split(',')
              .flatMap((id) => (memo.has(id) ? [[id, memo.get(id)!.value] as const] : [])),
          );
    const hidden = hiddenPhotos();
    return new Map(
      [...map].map(([id, v]) => [id, { ...v, photos: v.photos.filter((p) => !hidden.has(p.id)) }]),
    );
    // bump: 숨긴 사진이 바뀌면 다시 거른다
  }, [data, key, bump]); // eslint-disable-line react-hooks/exhaustive-deps
}
