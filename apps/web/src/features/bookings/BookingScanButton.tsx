import type { LocalDate } from '@trippocket/shared';
import { ClipboardPaste, ScanText } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  guessBookingKind,
  parseBoardingPass,
  scanBooking,
  type BookingScan,
} from '../../domain/bookingScan';
import { useTranslation } from '../../i18n';
import { shrinkImage } from '../../shared/lib/shrinkImage';
import { BottomSheet, Button, toast } from '../../shared/ui';

/** 브라우저 바코드 읽기 (Android Chrome 등 — 없는 브라우저는 글자 인식으로) */
type Detector = { detect: (img: ImageBitmapSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (o: { formats: string[] }) => Detector;

/** 탑승권 바코드(PDF417·Aztec·QR)를 기기 안에서 읽는다 — 사진을 보내지 않는다 */
async function readBoardingPass(file: Blob, ref: LocalDate): Promise<BookingScan | undefined> {
  const Ctor = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (!Ctor || typeof createImageBitmap !== 'function') return undefined;
  let img: ImageBitmap | undefined;
  try {
    img = await createImageBitmap(file);
    const codes = await new Ctor({
      formats: ['pdf417', 'aztec', 'qr_code', 'data_matrix'],
    }).detect(img);
    for (const c of codes) {
      const r = parseBoardingPass(c.rawValue, ref);
      if (r) return r;
    }
  } catch {
    // 지원하지 않는 형식·읽기 실패 — 글자 인식으로
  } finally {
    // 읽기에 실패해도 사진 메모리는 돌려준다
    img?.close();
  }
  return undefined;
}

/**
 * 사진으로 예약 정보 자동 채우기 (사용자 요청 2026-11-24, 같은 날 실험실 → 정식, ADR-0012 추가):
 * 1) 탑승권 바코드가 있으면 기기 안에서 읽고 끝 (사진을 보내지 않음) — 항공
 * 2) 없으면 고른 한 장만 글자 인식(홈 서버 → Google Vision → Azure, 안 되면 기기 안)으로 보내고,
 *    사진은 저장하지 않는다. 읽은 글로 예약 종류를 알아내고(모르면 지금 종류) 기기에서 칸으로 나눈다
 */
export function BookingScanButton({
  kind,
  refDate,
  currency,
  onScan,
}: {
  /** 지금 고른 종류 — 사진에서 종류를 알 수 없을 때 */
  kind: string;
  /** 연도 없는 날짜의 기준 (여행 시작일) */
  refDate: LocalDate;
  currency: string | undefined;
  onScan: (scan: BookingScan, kind: string, from: 'barcode' | 'text') => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // 실험실 "예약 글 붙여 넣기" (2026-12-11): 메일·문자 글을 같은 해석기로 — 인터넷 요청 없음
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  // "자동 채우기" 제목 + [글] [사진] 작은 버튼 한 줄 (2026-12-15 사용자 요청: 공간을 너무 차지함)
  return (
    <div role="group" aria-label={t('tool.autoFill')} className="flex items-center gap-2">
      <span aria-hidden="true" className="shrink-0 text-caption font-medium text-fg-sub">
        {t('tool.autoFill')}
      </span>
      {
        <>
          <Button
            variant="secondary"
            size="sm"
            className="min-w-0 flex-1"
            leading={<ClipboardPaste aria-hidden="true" className="size-4" />}
            onClick={() => setPasteOpen(true)}
          >
            {t('idea.pasteButton')}
          </Button>
          <BottomSheet open={pasteOpen} onOpenChange={setPasteOpen} title={t('idea.pasteTitle')}>
            <div className="flex flex-col gap-3 pb-2">
              <p className="text-caption text-fg-muted">{t('idea.pasteHint')}</p>
              <textarea
                aria-label={t('idea.pasteTitle')}
                value={pasted}
                maxLength={8000}
                rows={8}
                onChange={(e) => setPasted(e.target.value)}
                className="w-full rounded-btn border border-line bg-surface p-3 text-body-2"
              />
              <Button
                fullWidth
                disabled={!pasted.trim()}
                onClick={() => {
                  const text = pasted.trim();
                  const k = guessBookingKind(text) ?? kind;
                  const scan = scanBooking(text, { kind: k, ref: refDate });
                  const found = Object.values(scan).some((v) =>
                    Array.isArray(v) ? v.length > 0 : v !== undefined,
                  );
                  if (!found) {
                    toast(t('idea.pasteNone'));
                    return;
                  }
                  onScan(scan, k, 'text');
                  setPasted('');
                  setPasteOpen(false);
                }}
              >
                {t('idea.pasteApply')}
              </Button>
            </div>
          </BottomSheet>
        </>
      }
      <Button
        variant="secondary"
        size="sm"
        className="min-w-0 flex-1"
        loading={busy}
        leading={<ScanText aria-hidden="true" className="size-4" />}
        onClick={() => input.current?.click()}
      >
        {t('tool.scanButton')}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label={t('tool.scanInput')}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setBusy(true);
          void (async () => {
            try {
              const pass = await readBoardingPass(file, refDate);
              if (pass) {
                onScan(pass, 'flight', 'barcode');
                return;
              }
              const [{ readReceipt }, img] = await Promise.all([
                import('../../data/services/receiptOcr'),
                shrinkImage(file),
              ]);
              const r = await readReceipt(img, currency);
              const k = guessBookingKind(r.text) ?? kind;
              onScan(scanBooking(r.text, { kind: k, ref: refDate }), k, 'text');
            } catch {
              toast(t('tool.scanFailed'));
            } finally {
              setBusy(false);
            }
          })();
        }}
      />
    </div>
  );
}
