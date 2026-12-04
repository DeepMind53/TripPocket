/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * 서비스 워커 생성 (라이브러리 없이): 빌드 결과 파일 목록을 src/sw/sw-template.js에 넣어 dist/sw.js로.
 * 글꼴(woff2)은 미리 받지 않고 쓸 때 저장 — Pretendard 조각이 많아(약 3MB) 설치가 무거워지므로.
 * 예외: 고정폭 숫자 글꼴(jbmono, 약 8KB)은 예약번호·코드에 늘 쓰므로 미리 받는다 (docs/29 §3.3)
 */
function serviceWorker(): Plugin {
  return {
    name: 'trippocket-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const icons = readdirSync('public/icons')
        .filter((f) => f.endsWith('.png'))
        .map((f) => `/icons/${f}`);
      // 교통카드·승차권 사진 (약 290KB) — 현지에서 인터넷 없이도 보이게 미리 받는다
      const transit = readdirSync('public/transit')
        .filter((f) => f.endsWith('.jpg'))
        .map((f) => `/transit/${f}`);
      // 음식점 예약 앱 로고 (약 7KB, 2026-12-04)
      const reserve = readdirSync('public/reserve')
        .filter((f) => f.endsWith('.png'))
        .map((f) => `/reserve/${f}`);
      const files = Object.keys(bundle)
        .filter(
          (f) =>
            !f.endsWith('.map') &&
            (!f.endsWith('.woff2') || /(^|\/)jbmono-/.test(f)) &&
            f !== 'sw.js',
        )
        // 무료 지도 백업(MapLibre, 약 1.5MB)은 인터넷이 될 때만 쓰므로 미리 받지 않는다 (docs/23 §4)
        .filter((f) => !/(^|\/)(osmMap|maplibre-gl-worker)-/.test(f))
        // 기기 안 영수증 글자 인식(약 4MB)도 [분석]을 누를 때만 (ADR-0012)
        .filter((f) => !/(^|\/)(deviceOcr|worker\.min|tesseract-core)/.test(f))
        .map((f) => `/${f}`)
        .filter((f) => f !== '/index.html')
        .concat('/', '/boot.js', '/manifest.webmanifest', ...icons, ...transit, ...reserve)
        .sort();
      const version = createHash('sha256').update(files.join(' ')).digest('hex').slice(0, 12);
      const source = readFileSync('src/sw/sw-template.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

function devApiProxy() {
  const secret = process.env.TP_PROXY_SECRET;
  if (!secret) return {};
  const target = { target: 'http://127.0.0.1:8787', headers: { 'x-tp-proxy': secret } };
  return { proxy: { '/api': target, '/auth': target } };
}

/** public/_headers 의 "/*" 블록을 읽는다 */
function pagesHeaders(): Record<string, string> {
  const block = readFileSync('public/_headers', 'utf8')
    .split(/\n(?=\S)/)
    .find((b) => b.startsWith('/*'));
  return Object.fromEntries(
    (block ?? '')
      .split('\n')
      .slice(1)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]),
  );
}

/**
 * 앱 버전 = git에 올린 마지막 커밋 시각 (한국 시간 "2026.10.25 05:33", 사용자 요청 2026-10-25).
 * Cloudflare Pages도 git에서 빌드하므로 같은 값. git이 없으면 빌드한 시각
 */
function buildVersion(): string {
  let when = new Date();
  try {
    when = new Date(execSync('git log -1 --format=%cI', { encoding: 'utf8' }).trim());
  } catch {
    // git 없음 → 지금
  }
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(when)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}.${p.month}.${p.day} ${p.hour}:${p.minute}`;
}

export default defineConfig({
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(buildVersion()) },
  plugins: [react(), tailwindcss(), serviceWorker()],
  // 개발 중에는 Cloudflare Pages 프록시 대신 Vite가 홈 서버(127.0.0.1:8787)로 전달 (ADR-0006)
  server: { port: 5173, strictPort: true, ...devApiProxy() },
  // 배포(Cloudflare Pages)와 같은 보안 헤더로 미리보기 → E2E에서 CSP 위반을 잡는다
  preview: { port: 4173, strictPort: true, headers: pagesHeaders() },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // tests/integration: 서버 코드와 함께 도는 통합 테스트 (동기화)
    include: ['src/**/*.test.{ts,tsx}', 'tests/integration/**/*.test.ts'],
    css: false,
    // 화면 흐름 테스트가 여러 개 동시에 돌면 5초를 넘길 수 있다
    testTimeout: 15_000,
    // 화면을 닫은 뒤 늦게 끝난 기기 DB 작업이, 다음 테스트가 DB를 지워 닫은 탓에 실패하는 것만 무시한다
    // (실제 앱에서는 DB를 닫지 않는다 — CPU가 바쁠 때 가끔 생기던 시험 환경만의 문제, 2026-12-04)
    onUnhandledError: (error) =>
      (error as { name?: string; inner?: { name?: string } }).name !== 'DatabaseClosedError' &&
      (error as { inner?: { name?: string } }).inner?.name !== 'DatabaseClosedError',
  },
});
