"""실물 그림을 그림체로 바꾸기 (모양은 그대로, 붓질·선·색만 바꾼다).

사용: python style.py <in.png> <out_dir> [oil,sketch,anime]
- AI 다시 그리기는 모양을 바꿔 버려서(첨성대가 탑으로 바뀜), 필터로 그림체를 입힌다.
- oil: 쿠와하라 필터(붓 자국 덩어리) + 채도 올림 + 캔버스 결
- sketch: 연필 선(색 닷지) + 옅은 수채 색
- anime: 색 단순화 + 윤곽선 + 밝은 색
"""
import sys
from pathlib import Path
import cv2
import numpy as np


def kuwahara(img, r):
    """네 사분면 중 분산이 가장 작은 쪽의 평균 색: 경계는 살리고 면은 붓질처럼 뭉갠다."""
    f = img.astype(np.float32)
    k = (r + 1, r + 1)
    mean = cv2.blur(f, k)
    sq = cv2.blur(f * f, k)
    var = (sq - mean * mean).sum(axis=2)
    h, w = var.shape
    pad = r
    mp = cv2.copyMakeBorder(mean, pad, pad, pad, pad, cv2.BORDER_REFLECT)
    vp = cv2.copyMakeBorder(var, pad, pad, pad, pad, cv2.BORDER_REFLECT)
    offs = [(-r // 2, -r // 2), (-r // 2, r // 2), (r // 2, -r // 2), (r // 2, r // 2)]
    best_v = np.full((h, w), np.inf, np.float32)
    out = np.zeros_like(f)
    for dy, dx in offs:
        v = vp[pad + dy:pad + dy + h, pad + dx:pad + dx + w]
        m = mp[pad + dy:pad + dy + h, pad + dx:pad + dx + w]
        sel = v < best_v
        best_v[sel] = v[sel]
        out[sel] = m[sel]
    return out.clip(0, 255).astype(np.uint8)


def saturate(img, s=1.25, v=1.05):
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[..., 1] *= s
    hsv[..., 2] *= v
    return cv2.cvtColor(hsv.clip(0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)


def canvas(img, amt=10):
    rng = np.random.default_rng(1)
    n = rng.normal(0, 1, img.shape[:2]).astype(np.float32)
    n = cv2.GaussianBlur(n, (0, 0), 0.8)
    weave = (np.sin(np.arange(img.shape[1]) * 1.6)[None, :] + np.sin(np.arange(img.shape[0]) * 1.6)[:, None]) * 0.5
    t = (n + weave) * amt / 2
    return (img.astype(np.float32) + t[..., None]).clip(0, 255).astype(np.uint8)


def oil(img):
    a = cv2.edgePreservingFilter(img, flags=1, sigma_s=40, sigma_r=0.35)
    a = kuwahara(a, 3)
    return canvas(saturate(a, 1.3, 1.05), 8)


def sketch(img):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    inv = 255 - g
    blur = cv2.GaussianBlur(inv, (0, 0), 6)
    pencil = cv2.divide(g, 255 - blur, scale=256)
    pencil = cv2.convertScaleAbs(pencil, alpha=1.15, beta=-25)
    wash = saturate(cv2.bilateralFilter(img, 9, 60, 9), 0.75, 1.15)
    wash = cv2.addWeighted(wash, 0.45, np.full_like(wash, 250), 0.55, 0)
    p = (pencil.astype(np.float32) / 255)[..., None]
    return canvas((wash.astype(np.float32) * p).clip(0, 255).astype(np.uint8), 6)


def anime(img):
    s = img
    for _ in range(4):
        s = cv2.bilateralFilter(s, 9, 40, 7)
    z = s.reshape(-1, 3).astype(np.float32)
    _, lab, cen = cv2.kmeans(z, 24, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0), 3, cv2.KMEANS_PP_CENTERS)
    q = cen[lab.flatten()].reshape(img.shape).astype(np.uint8)
    q = saturate(q, 1.35, 1.08)
    g = cv2.cvtColor(cv2.medianBlur(img, 5), cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(cv2.GaussianBlur(g, (0, 0), 1.2), 60, 140)
    q[edges > 0] = (q[edges > 0] * 0.35).astype(np.uint8)
    return q


STYLES = {"oil": oil, "sketch": sketch, "anime": anime}


def main():
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    names = sys.argv[3].split(",") if len(sys.argv) > 3 else list(STYLES)
    out.mkdir(parents=True, exist_ok=True)
    img = cv2.imread(str(src))
    for n in names:
        cv2.imwrite(str(out / f"{src.stem}-{n}.png"), STYLES[n](img))


if __name__ == "__main__":
    main()
