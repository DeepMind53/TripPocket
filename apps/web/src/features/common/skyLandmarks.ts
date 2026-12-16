import type { Landmark } from '../../domain/skyScene';
import type { SkyColors, SkyHandle } from './skyExtras';

/**
 * 도시 상징 실루엣 (2026-12-16 사용자 요청 "한국·대만·일본·중국 큰 도시는 특색 컨셉으로") — 화면 아래 오른쪽에 흐리게.
 * 서울 남산타워 · 부산 광안대교 · 경주 첨성대 · 제주 한라산 · 전주·안동·수원 한옥 지붕 · 도쿄 스카이트리 · 오사카성 ·
 * 교토 오층탑 · 나라 사슴 · 히로시마 바다 도리이 · 하코네·시즈오카 후지산 · 요코하마 관람차 · 후쿠오카 포장마차 ·
 * 타이베이 101 · 상하이 둥팡밍주 · 베이징 만리장성 · 구이린·장자제 봉우리.
 * 밤엔 불빛이 켜진다. 누르면: 탑 불빛 반짝 · 다리 불빛 색 바꿈 · 첨성대 위로 별 · 관람차 빨리 · 사슴 인사 · 포장마차 김
 */
const TAU = Math.PI * 2;

export function createLandmark(
  c: CanvasRenderingContext2D,
  kind: Landmark,
  colors: SkyColors,
  dims: { w: () => number; h: () => number; floor: () => number },
  night: boolean,
): SkyHandle {
  const W = dims.w;
  const F = dims.floor;
  const palette = [colors.red, colors.yellow, colors.purple, colors.aurora, colors.lantern];
  let flash = 0;
  let hue = 0;
  let spin = 0;
  let wheel = 0;
  let bow = 0;
  let deerX = -40;
  let star: { y: number; t: number } | null = null;
  let steam = 0;
  /** 실루엣 중심 x (오른쪽 아래) */
  const cx = () => W() * 0.74;

  function step(dt: number) {
    flash = Math.max(0, flash - dt);
    bow = Math.max(0, bow - dt);
    steam = Math.max(0, steam - dt * 0.5);
    wheel += dt * (0.12 + spin);
    spin = Math.max(0, spin - dt * 0.3);
    if (kind === 'deer' && bow <= 0) {
      deerX += 14 * dt;
      if (deerX > W() + 40) deerX = -40;
    }
    if (star) {
      star.y -= 40 * dt;
      star.t -= dt;
      if (star.t <= 0) star = null;
    }
  }

  const fill = (a = 0.22) => {
    c.globalAlpha = a;
    c.fillStyle = colors.ink;
  };
  const light = (px: number, py: number, r: number, color: string, a = 0.85) => {
    c.globalAlpha = a;
    c.fillStyle = color;
    c.beginPath();
    c.arc(px, py, r, 0, TAU);
    c.fill();
  };
  const blink = (t: number, k: number) => Math.sin(t * 3 + k * 1.7) > 0 || flash > 0;

  function back(t: number) {
    const x = cx();
    const y = F();
    c.save();
    switch (kind) {
      case 'namsan': {
        // 산 + 가는 탑 + 전망대
        fill(0.16);
        c.beginPath();
        c.moveTo(x - 110, y);
        c.quadraticCurveTo(x, y - 90, x + 110, y);
        c.fill();
        fill();
        c.fillRect(x - 3, y - 190, 6, 130);
        c.beginPath();
        c.ellipse(x, y - 150, 14, 6, 0, 0, TAU);
        c.fill();
        c.fillRect(x - 1, y - 222, 2, 34);
        if (night) light(x, y - 222, 2.4, colors.red, blink(t, 0) ? 0.9 : 0.25);
        if (night || flash > 0)
          for (let k = 0; k < 5; k++) light(x - 10 + k * 5, y - 150, 1.4, palette[(k + hue) % 5]!);
        break;
      }
      case 'gwangan': {
        // 바다 위 현수교: 탑 두 개 + 늘어진 케이블
        const w = W();
        fill();
        c.fillRect(0, y - 46, w, 5);
        for (const px of [w * 0.3, w * 0.7]) c.fillRect(px - 3, y - 110, 6, 110);
        c.globalAlpha = 0.3;
        c.strokeStyle = colors.ink;
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(0, y - 70);
        c.quadraticCurveTo(w * 0.15, y - 60, w * 0.3, y - 108);
        c.quadraticCurveTo(w * 0.5, y - 40, w * 0.7, y - 108);
        c.quadraticCurveTo(w * 0.85, y - 60, w, y - 70);
        c.stroke();
        if (night)
          for (let k = 0; k < 24; k++) {
            const f = k / 23;
            light(f * w, y - 44, 1.6, palette[(Math.floor(f * 5 + t * 0.5) + hue) % 5]!, 0.7);
          }
        break;
      }
      case 'cheomseongdae': {
        // 병 모양 돌탑 + 위 네모 틀
        fill(0.26);
        c.beginPath();
        c.moveTo(x - 22, y);
        c.bezierCurveTo(x - 26, y - 50, x - 10, y - 80, x - 11, y - 100);
        c.lineTo(x + 11, y - 100);
        c.bezierCurveTo(x + 10, y - 80, x + 26, y - 50, x + 22, y);
        c.closePath();
        c.fill();
        c.fillRect(x - 15, y - 110, 30, 8);
        c.fillRect(x - 13, y - 118, 26, 6);
        c.globalCompositeOperation = 'destination-out';
        c.fillRect(x - 5, y - 60, 10, 10);
        c.globalCompositeOperation = 'source-over';
        if (star) light(x, y - 120 + star.y, 2.5, colors.star, Math.min(1, star.t));
        break;
      }
      case 'hallasan': {
        fill(0.18);
        c.beginPath();
        c.moveTo(x - 200, y);
        c.bezierCurveTo(x - 120, y - 40, x - 50, y - 110, x - 18, y - 118);
        c.lineTo(x + 18, y - 118);
        c.bezierCurveTo(x + 50, y - 110, x + 120, y - 40, x + 200, y);
        c.fill();
        // 꼭대기 백록담 눈
        c.globalAlpha = 0.5;
        c.fillStyle = colors.frost;
        c.beginPath();
        c.moveTo(x - 30, y - 112);
        c.lineTo(x + 30, y - 112);
        c.lineTo(x + 18, y - 118);
        c.lineTo(x - 18, y - 118);
        c.fill();
        break;
      }
      case 'hanok': {
        // 한옥 세 채: 돌 기단 · 기둥과 창살 벽 · 가운데가 처지고 처마 끝이 올라간 기와지붕 · 용마루 (2026-12-16 다시 그림)
        for (const [dx, s] of [
          [-78, 0.78],
          [8, 1],
          [92, 0.72],
        ] as const) {
          const hx = x + dx;
          // 기단
          fill(0.2);
          c.fillRect(hx - 40 * s, y - 7 * s, 80 * s, 7 * s);
          // 벽 (옅게) + 기둥
          fill(0.12);
          c.fillRect(hx - 30 * s, y - 38 * s, 60 * s, 31 * s);
          fill(0.26);
          for (const px of [-30, -11, 8, 26]) c.fillRect(hx + px * s, y - 38 * s, 4 * s, 31 * s);
          // 지붕: 아래 선은 가운데가 처지고 양 끝이 올라간다
          fill(0.28);
          c.beginPath();
          c.moveTo(hx - 58 * s, y - 50 * s);
          c.quadraticCurveTo(hx - 40 * s, y - 38 * s, hx - 18 * s, y - 39 * s);
          c.lineTo(hx + 18 * s, y - 39 * s);
          c.quadraticCurveTo(hx + 40 * s, y - 38 * s, hx + 58 * s, y - 50 * s);
          c.quadraticCurveTo(hx + 40 * s, y - 47 * s, hx + 28 * s, y - 60 * s);
          c.lineTo(hx - 28 * s, y - 60 * s);
          c.quadraticCurveTo(hx - 40 * s, y - 47 * s, hx - 58 * s, y - 50 * s);
          c.closePath();
          c.fill();
          // 용마루 (양 끝이 살짝 올라감)
          c.beginPath();
          c.moveTo(hx - 34 * s, y - 64 * s);
          c.quadraticCurveTo(hx, y - 59 * s, hx + 34 * s, y - 64 * s);
          c.lineTo(hx + 32 * s, y - 59 * s);
          c.quadraticCurveTo(hx, y - 56 * s, hx - 32 * s, y - 59 * s);
          c.closePath();
          c.fill();
          if (night) {
            // 창호지 불빛
            c.globalAlpha = 0.5;
            c.fillStyle = colors.lantern;
            c.fillRect(hx - 25 * s, y - 32 * s, 13 * s, 18 * s);
            c.fillRect(hx + 13 * s, y - 32 * s, 12 * s, 18 * s);
          }
        }
        break;
      }
      case 'skytree': {
        fill();
        c.beginPath();
        c.moveTo(x - 16, y);
        c.lineTo(x - 4, y - 230);
        c.lineTo(x + 4, y - 230);
        c.lineTo(x + 16, y);
        c.fill();
        c.fillRect(x - 9, y - 150, 18, 8);
        c.fillRect(x - 7, y - 200, 14, 6);
        c.fillRect(x - 1, y - 262, 2, 34);
        if (night) {
          // 보라·하늘색 불빛이 위로 흐른다
          for (let k = 0; k < 10; k++) {
            const f = (k / 10 + t * 0.15) % 1;
            light(x, y - f * 230, 1.6, k % 2 ? colors.purple : colors.aurora, 0.6 + flash * 0.4);
          }
        }
        break;
      }
      case 'castle': {
        // 돌담 + 3층 지붕
        fill(0.2);
        c.beginPath();
        c.moveTo(x - 70, y);
        c.lineTo(x - 56, y - 40);
        c.lineTo(x + 56, y - 40);
        c.lineTo(x + 70, y);
        c.fill();
        fill();
        for (let k = 0; k < 4; k++) {
          const yy = y - 40 - k * 26;
          const half = 50 - k * 10;
          c.beginPath();
          c.moveTo(x - half - 8, yy - 14);
          c.quadraticCurveTo(x, yy - 22, x + half + 8, yy - 14);
          c.lineTo(x + half, yy - 6);
          c.lineTo(x - half, yy - 6);
          c.fill();
          c.fillRect(x - half + 6, yy - 6, (half - 6) * 2, 6);
        }
        if (night)
          for (let k = 0; k < 3; k++) light(x - 16 + k * 16, y - 60 - k * 18, 1.6, colors.lantern);
        break;
      }
      case 'pagoda': {
        // 오층탑 + 앞에 도리이
        fill();
        for (let k = 0; k < 5; k++) {
          const yy = y - 20 - k * 30;
          const half = 34 - k * 4;
          c.beginPath();
          c.moveTo(x - half, yy);
          c.quadraticCurveTo(x, yy - 8, x + half, yy);
          c.lineTo(x + half - 6, yy - 6);
          c.lineTo(x - half + 6, yy - 6);
          c.fill();
          c.fillRect(x - 12 + k, yy - 30, 24 - k * 2, 24);
        }
        c.fillRect(x - 1, y - 190, 2, 30);
        c.globalAlpha = 0.35;
        c.fillStyle = colors.red;
        const tx = x - 90;
        c.fillRect(tx - 26, y - 70, 52, 6);
        c.fillRect(tx - 22, y - 60, 44, 4);
        c.fillRect(tx - 18, y - 70, 5, 70);
        c.fillRect(tx + 13, y - 70, 5, 70);
        break;
      }
      case 'torii': {
        // 바다에 선 붉은 도리이 + 물결 반사
        const tx = x;
        c.globalAlpha = 0.45;
        c.fillStyle = colors.red;
        c.beginPath();
        c.moveTo(tx - 50, y - 106);
        c.quadraticCurveTo(tx, y - 116, tx + 50, y - 106);
        c.lineTo(tx + 46, y - 98);
        c.lineTo(tx - 46, y - 98);
        c.fill();
        c.fillRect(tx - 38, y - 84, 76, 6);
        c.fillRect(tx - 32, y - 98, 7, 98);
        c.fillRect(tx + 25, y - 98, 7, 98);
        c.globalAlpha = 0.25;
        c.strokeStyle = colors.water;
        c.lineWidth = 1.2;
        for (let k = 0; k < 4; k++) {
          c.beginPath();
          for (let px = tx - 80; px <= tx + 80; px += 8)
            c.lineTo(px, y - 8 - k * 10 + Math.sin(px / 14 + t * 2 + k) * 2);
          c.stroke();
        }
        break;
      }
      case 'fuji': {
        fill(0.2);
        c.beginPath();
        c.moveTo(x - 190, y);
        c.lineTo(x - 30, y - 130);
        c.lineTo(x + 30, y - 130);
        c.lineTo(x + 190, y);
        c.fill();
        c.globalAlpha = 0.6;
        c.fillStyle = colors.frost;
        c.beginPath();
        c.moveTo(x - 30, y - 130);
        c.lineTo(x + 30, y - 130);
        c.lineTo(x + 62, y - 104);
        c.lineTo(x + 40, y - 110);
        c.lineTo(x + 18, y - 98);
        c.lineTo(x - 6, y - 110);
        c.lineTo(x - 28, y - 100);
        c.lineTo(x - 62, y - 104);
        c.fill();
        break;
      }
      case 'ferris': {
        const r = 70;
        const hy = y - r - 18;
        c.globalAlpha = 0.3;
        c.strokeStyle = colors.ink;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, hy, r, 0, TAU);
        c.moveTo(x - 30, y);
        c.lineTo(x, hy);
        c.lineTo(x + 30, y);
        c.stroke();
        c.lineWidth = 0.8;
        for (let k = 0; k < 12; k++) {
          const a = wheel + (k / 12) * TAU;
          c.beginPath();
          c.moveTo(x, hy);
          c.lineTo(x + Math.cos(a) * r, hy + Math.sin(a) * r);
          c.stroke();
          const color = night ? palette[(k + hue) % 5]! : colors.ink;
          light(x + Math.cos(a) * r, hy + Math.sin(a) * r + 4, 4, color, night ? 0.7 : 0.3);
        }
        break;
      }
      case 'yatai': {
        // 포장마차: 지붕·노렌·초롱 (밤에 불빛·김)
        fill(0.28);
        c.fillRect(x - 46, y - 74, 92, 8);
        c.fillRect(x - 40, y - 30, 80, 30);
        c.fillRect(x - 42, y - 66, 4, 36);
        c.fillRect(x + 38, y - 66, 4, 36);
        c.globalAlpha = 0.35;
        c.fillStyle = colors.red;
        for (let k = 0; k < 5; k++) c.fillRect(x - 36 + k * 15, y - 66, 12, 16);
        for (const lx of [x - 50, x + 50]) {
          light(lx, y - 58, 7, colors.lantern, night ? 0.75 : 0.35);
        }
        if (night || steam > 0)
          for (let k = 0; k < 3; k++) {
            const f = (t * 0.4 + k / 3) % 1;
            c.globalAlpha = (1 - f) * (0.25 + steam * 0.4);
            c.fillStyle = colors.frost;
            c.beginPath();
            c.arc(x - 10 + k * 10 + Math.sin(f * 6 + k) * 4, y - 30 - f * 50, 5 + f * 6, 0, TAU);
            c.fill();
          }
        break;
      }
      case 'taipei101': {
        fill();
        c.fillRect(x - 16, y - 40, 32, 40);
        for (let k = 0; k < 8; k++) {
          const yy = y - 40 - k * 22;
          c.beginPath();
          c.moveTo(x - 12, yy);
          c.lineTo(x - 17, yy - 22);
          c.lineTo(x + 17, yy - 22);
          c.lineTo(x + 12, yy);
          c.fill();
        }
        c.fillRect(x - 6, y - 236, 12, 14);
        c.fillRect(x - 1, y - 270, 2, 34);
        if (night)
          for (let k = 0; k < 8; k++)
            light(
              x,
              y - 50 - k * 22,
              1.8,
              palette[(k + hue + Math.floor(t)) % 5]!,
              0.55 + flash * 0.4,
            );
        break;
      }
      case 'pearl': {
        fill();
        for (const dx of [-14, 0, 14]) c.fillRect(x + dx - 2, y - 150, 4, 150);
        c.beginPath();
        c.arc(x, y - 78, 22, 0, TAU);
        c.arc(x, y - 168, 15, 0, TAU);
        c.arc(x, y - 212, 6, 0, TAU);
        c.fill();
        c.fillRect(x - 2, y - 250, 4, 90);
        if (night) {
          light(x, y - 78, 6, colors.purple, 0.6 + flash * 0.4);
          light(x, y - 168, 5, colors.red, 0.6 + flash * 0.4);
        }
        break;
      }
      case 'greatWall': {
        // 능선을 따라 성벽 + 망루
        const w = W();
        const ridge = (px: number) => y - 50 - Math.sin((px / w) * Math.PI * 1.6 + 0.4) * 38;
        fill(0.16);
        c.beginPath();
        c.moveTo(0, y);
        for (let px = 0; px <= w; px += 8) c.lineTo(px, ridge(px) + 6);
        c.lineTo(w, y);
        c.fill();
        fill(0.28);
        c.lineWidth = 5;
        c.strokeStyle = colors.ink;
        c.beginPath();
        for (let px = 0; px <= w; px += 8) c.lineTo(px, ridge(px) - 2);
        c.stroke();
        for (const f of [0.15, 0.45, 0.78]) {
          const px = f * w;
          c.fillRect(px - 9, ridge(px) - 20, 18, 18);
        }
        break;
      }
      case 'karst': {
        // 둥근 봉우리 여러 개 + 안개 띠
        const w = W();
        for (const [f, hgt, a] of [
          [0.1, 120, 0.12],
          [0.32, 170, 0.18],
          [0.55, 130, 0.14],
          [0.78, 190, 0.2],
          [0.95, 110, 0.12],
        ] as const) {
          const px = f * w;
          c.globalAlpha = a;
          c.fillStyle = colors.ink;
          c.beginPath();
          c.moveTo(px - 34, y);
          c.bezierCurveTo(px - 30, y - hgt, px + 30, y - hgt, px + 34, y);
          c.fill();
        }
        c.globalAlpha = 0.35;
        c.fillStyle = colors.frost;
        c.fillRect(0, y - 60 + Math.sin(t * 0.3) * 6, w, 14);
        break;
      }
      case 'deer': {
        // 나라 사슴: 천천히 걷다가, 누르면 고개 숙여 인사
        const bob = bow > 0 ? 0 : Math.abs(Math.sin(t * 4)) * 2;
        const head = bow > 0 ? Math.sin((1 - bow / 1.5) * Math.PI) * 0.9 : 0;
        // 1.6배로 그린다
        c.translate(deerX, y);
        c.scale(1.6, 1.6);
        c.translate(-deerX, -y);
        const px = deerX;
        const py = y - 19 - bob;
        fill(0.4);
        c.beginPath();
        c.ellipse(px, py, 15, 7, 0, 0, TAU);
        // 꼬리
        c.ellipse(px - 15, py - 4, 3, 2, -0.6, 0, TAU);
        c.fill();
        c.lineWidth = 2.2;
        c.lineCap = 'round';
        c.strokeStyle = colors.ink;
        c.beginPath();
        for (const lx of [-10, -5, 7, 12]) {
          c.moveTo(px + lx, py + 4);
          c.lineTo(px + lx + (bow > 0 ? 0 : Math.sin(t * 4 + lx) * 2), y);
        }
        c.stroke();
        // 목·머리·귀 (인사하면 앞으로 숙인다)
        c.save();
        c.translate(px + 11, py - 3);
        c.rotate(head);
        c.lineWidth = 4.5;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(5, -9);
        c.stroke();
        c.beginPath();
        c.ellipse(9, -11, 6, 3.4, 0.35, 0, TAU);
        c.moveTo(4, -13);
        c.lineTo(1, -18);
        c.lineTo(6, -14);
        c.fill();
        c.restore();
        break;
      }
    }
    c.restore();
    c.globalAlpha = 1;
  }

  function tap(px: number, py: number): boolean {
    const x = cx();
    const y = F();
    if (kind === 'deer') {
      if (Math.abs(px - deerX) < 36 && py > y - 70) {
        bow = 1.5;
        return true;
      }
      return false;
    }
    if (kind === 'gwangan' || kind === 'greatWall' || kind === 'karst') {
      if (py > y - 120) {
        hue++;
        flash = 1;
        return true;
      }
      return false;
    }
    if (Math.abs(px - x) > 90 || py < y - 270) return false;
    if (kind === 'cheomseongdae') star = { y: 0, t: 2.5 };
    if (kind === 'ferris') spin = 1.5;
    if (kind === 'yatai') steam = 1;
    hue++;
    flash = 1;
    return true;
  }

  return { step, back, front: () => undefined, tap };
}
