/**
 * 사진 축소판 (docs/35 A2, 2026-12-04): 목록(일정 사진 줄·사진 모아보기)에는 원본(약 1600px) 대신 작은 그림을 쓴다.
 * 기기 안에서만 만든다(브라우저 그림판, 새 라이브러리 없음). 만들 수 없는 환경이면 null — 그때는 원본을 그린다
 */
export const THUMB_PX = 320;

export async function makeThumb(blob: Blob, size = THUMB_PX): Promise<Blob | null> {
  try {
    if (typeof createImageBitmap !== 'function') return null;
    const bmp = await createImageBitmap(blob);
    try {
      const scale = Math.min(1, size / Math.min(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      if (typeof OffscreenCanvas !== 'undefined') {
        const c = new OffscreenCanvas(w, h);
        c.getContext('2d')?.drawImage(bmp, 0, 0, w, h);
        return await c.convertToBlob({ type: 'image/jpeg', quality: 0.75 });
      }
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')?.drawImage(bmp, 0, 0, w, h);
      return await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.75));
    } finally {
      bmp.close();
    }
  } catch {
    return null;
  }
}
