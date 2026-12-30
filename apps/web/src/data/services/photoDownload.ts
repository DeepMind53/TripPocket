import { tripPhotoUrl, type RemotePhoto } from '../api/tripPhotos';
import { photoRepo } from '../repositories/photoRepo';

/**
 * 여행 사진 모두 받기 (2026-12-23 사용자 요청): 내 사진(기기) + 멤버가 공유한 사진(서버)을 파일로 모아
 * 휴대폰은 공유 시트(사진 앱에 저장), 안 되면 하나씩 내려받기. 새 라이브러리(압축 등) 없이
 */
const safe = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || 'trip';

export async function collectTripFiles(
  tripId: string,
  title: string,
  remote: readonly RemotePhoto[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ files: File[]; missed: number }> {
  const local = await photoRepo.listPhotosByTrip(tripId);
  const localIds = new Set(local.map((p) => p.id));
  const others = remote.filter((r) => !localIds.has(r.id));
  const total = local.length + others.length;
  const files: File[] = [];
  let missed = 0;
  const name = (n: number) => `trippocket-${safe(title)}-${String(n).padStart(3, '0')}.jpg`;
  for (const p of local) {
    files.push(new File([p.blob], name(files.length + 1), { type: 'image/jpeg' }));
    onProgress?.(files.length, total);
  }
  for (const r of others) {
    try {
      const res = await fetch(tripPhotoUrl(r.id), { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      files.push(new File([await res.blob()], name(files.length + 1), { type: 'image/jpeg' }));
    } catch {
      // 못 받은 사진은 세어 알린다 (다시 누르면 다시)
      missed++;
    }
    onProgress?.(files.length, total);
  }
  return { files, missed };
}

/** 저장: 공유 시트(여러 장 한 번에) → 안 되면 하나씩 내려받기. 사용자가 취소하면 false */
export async function saveFiles(files: readonly File[], title: string): Promise<boolean> {
  if (!files.length) return false;
  if (navigator.canShare?.({ files: [...files] })) {
    try {
      await navigator.share({ files: [...files], title });
      return true;
    } catch (e) {
      if ((e as { name?: string }).name === 'AbortError') return false;
    }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    await new Promise((ok) => setTimeout(ok, 250));
  }
  return true;
}
