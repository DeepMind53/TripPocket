import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { OSM_STYLE } from './osmMap';

/**
 * 여행 경로 다시 보기 지도 (실험실 routeReplay, 2026-12-23): OpenFreeMap 무료 지도를 연하게 —
 * 가게·정류장 이름은 숨기고 나머지 글자·도형은 흐리게. 동선은 지도 위 선으로, 움직이는 점은 호출한 쪽 요소.
 * 이미지·동영상 저장을 위해 그림판 내용을 남겨 둔다 (preserveDrawingBuffer). 누를 때만 불러온다
 */
export interface ReplaySegment {
  coords: [number, number][];
  color: string;
}

export interface ReplayMapHandle {
  /** 그린 동선(지나온 길) */
  setRoute(segments: readonly ReplaySegment[]): void;
  /** 들른 장소 점 */
  setStops(stops: readonly { lng: number; lat: number; color: string }[]): void;
  /** 움직이는 점 */
  setDot(lng: number, lat: number): void;
  moveCamera(
    to: { lng: number; lat: number },
    opts: { zoom: number; duration: number; fly: boolean },
  ): void;
  fit(points: readonly { lng: number; lat: number }[], duration: number): void;
  canvas(): HTMLCanvasElement;
  destroy(): void;
}

const HIDE = /poi|transit|housenumber|shield|aerialway|ferry|oneway/i;

/** 연한 지도를 띄우고 다 뜰 때까지 기다린다 */
async function openSoftMap(
  el: HTMLElement,
  start: { lng: number; lat: number },
  extra?: Partial<maplibregl.MapOptions>,
): Promise<maplibregl.Map> {
  maplibregl.setWorkerUrl(workerUrl);
  const map = new maplibregl.Map({
    container: el,
    style: OSM_STYLE,
    center: [start.lng, start.lat],
    zoom: 13,
    interactive: false,
    // 출처는 지도 아래 글자로 (재생 카드를 가리지 않게, 2026-12-23)
    attributionControl: false,
    canvasContextAttributes: { preserveDrawingBuffer: true },
    ...extra,
  });
  try {
    await new Promise<void>((resolve, reject) => {
      // 작은 그림·타일 하나가 실패해도 지도는 뜬다 — 15초 안에 다 뜨지 않을 때만 실패로 (2026-12-23)
      const timer = window.setTimeout(() => reject(new Error('replay map timeout')), 15_000);
      map.once('load', () => {
        window.clearTimeout(timer);
        resolve();
      });
    });
  } catch (e) {
    map.remove();
    throw e;
  }
  // 칸 크기가 늦게 정해져도 꽉 차게
  map.resize();
  // 연하게: 잡다한 이름은 숨기고, 글자·도형은 흐리게
  for (const layer of map.getStyle().layers ?? []) {
    try {
      if (layer.type === 'symbol') {
        if (HIDE.test(layer.id)) map.setLayoutProperty(layer.id, 'visibility', 'none');
        else map.setPaintProperty(layer.id, 'text-opacity', 0.55);
      } else if (layer.type === 'fill') map.setPaintProperty(layer.id, 'fill-opacity', 0.55);
      else if (layer.type === 'line') map.setPaintProperty(layer.id, 'line-opacity', 0.45);
    } catch {
      // 바꿀 수 없는 층은 그대로
    }
  }
  return map;
}

/** 동영상용 지도: 화면 밖에서 한 장면씩 바로 그린다 (동선은 호출한 쪽이 그림판에 얹는다) */
export interface FrameMap {
  /** 그 위치를 그린다 — 지도 조각이 오기를 잠깐(최대 1.5초) 기다린다 */
  show(camera: { lng: number; lat: number; zoom: number }): Promise<void>;
  /** 마지막에 그린 장면에서의 자리 (지도 px) */
  project(lng: number, lat: number): { x: number; y: number };
  /** 모든 장소가 보이는 위치 */
  cameraFor(points: readonly { lng: number; lat: number }[]): {
    lng: number;
    lat: number;
    zoom: number;
  };
  canvas(): HTMLCanvasElement;
  destroy(): void;
}

export async function mountFrameMap(
  el: HTMLElement,
  start: { lng: number; lat: number },
  pixelRatio: number,
): Promise<FrameMap> {
  // 장면을 실제 시간보다 빨리 그리므로 이름이 서서히 나타나는 효과는 끈다
  const map = await openSoftMap(el, start, { pixelRatio, fadeDuration: 0 });
  return {
    async show({ lng, lat, zoom }) {
      map.jumpTo({ center: [lng, lat], zoom });
      map.redraw();
      const until = performance.now() + 1500;
      while (!map.areTilesLoaded() && performance.now() < until) {
        await new Promise((r) => setTimeout(r, 16));
        map.redraw();
      }
    },
    project: (lng, lat) => map.project([lng, lat]),
    cameraFor(points) {
      const c = map.cameraForBounds(boundsOf(points), { padding: 48, maxZoom: 14 });
      const center = maplibregl.LngLat.convert(c?.center ?? map.getCenter());
      return { lng: center.lng, lat: center.lat, zoom: c?.zoom ?? map.getZoom() };
    },
    canvas: () => map.getCanvas(),
    destroy: () => map.remove(),
  };
}

function boundsOf(points: readonly { lng: number; lat: number }[]): maplibregl.LngLatBounds {
  const b = new maplibregl.LngLatBounds();
  points.forEach((p) => b.extend([p.lng, p.lat]));
  return b;
}

export async function mountReplayMap(
  el: HTMLElement,
  start: { lng: number; lat: number },
  dotEl: HTMLElement,
): Promise<ReplayMapHandle> {
  const map = await openSoftMap(el, start);
  const empty = { type: 'FeatureCollection' as const, features: [] };
  map.addSource('replay-route', { type: 'geojson', data: empty });
  map.addLayer({
    id: 'replay-route-halo',
    type: 'line',
    source: 'replay-route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.9 },
  });
  map.addLayer({
    id: 'replay-route',
    type: 'line',
    source: 'replay-route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 4 },
  });
  map.addSource('replay-stops', { type: 'geojson', data: empty });
  map.addLayer({
    id: 'replay-stops',
    type: 'circle',
    source: 'replay-stops',
    paint: {
      'circle-radius': 5,
      'circle-color': '#ffffff',
      'circle-stroke-color': ['get', 'color'],
      'circle-stroke-width': 3,
    },
  });
  const dot = new maplibregl.Marker({ element: dotEl })
    .setLngLat([start.lng, start.lat])
    .addTo(map);

  return {
    setRoute(segments) {
      map.getSource<maplibregl.GeoJSONSource>('replay-route')?.setData({
        type: 'FeatureCollection',
        features: segments
          .filter((s) => s.coords.length > 1)
          .map((s) => ({
            type: 'Feature' as const,
            properties: { color: s.color },
            geometry: { type: 'LineString' as const, coordinates: s.coords },
          })),
      });
    },
    setStops(stops) {
      map.getSource<maplibregl.GeoJSONSource>('replay-stops')?.setData({
        type: 'FeatureCollection',
        features: stops.map((s) => ({
          type: 'Feature' as const,
          properties: { color: s.color },
          geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] },
        })),
      });
    },
    setDot(lng, lat) {
      dot.setLngLat([lng, lat]);
    },
    moveCamera(to, { zoom, duration, fly }) {
      const opts = { center: [to.lng, to.lat] as [number, number], zoom, duration };
      if (duration <= 0) map.jumpTo(opts);
      // 비행기 구간은 크게 멀어졌다가 도착 도시로 다가간다
      else if (fly) map.flyTo({ ...opts, curve: 1.8, essential: true });
      else map.easeTo({ ...opts, essential: true });
    },
    fit(points, duration) {
      if (points.length === 0) return;
      map.fitBounds(boundsOf(points), { padding: 48, duration, maxZoom: 14 });
    },
    canvas() {
      return map.getCanvas();
    },
    destroy() {
      dot.remove();
      map.remove();
    },
  };
}
