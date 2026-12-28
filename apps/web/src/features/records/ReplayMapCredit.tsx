/** 지도 출처 — 지도 위 대신 아래에 (2026-12-23 사용자 요청) */
export function ReplayMapCredit() {
  return (
    <p className="-mt-2 text-right text-micro text-fg-muted">
      <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
        OpenFreeMap
      </a>
      {' © '}
      <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">
        OpenMapTiles
      </a>
      {' © '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        OpenStreetMap
      </a>
    </p>
  );
}
