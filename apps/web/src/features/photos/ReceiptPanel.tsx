import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import type { PhotoRow } from '../../data/db';
import { photoRepo } from '../../data/repositories/photoRepo';
import { readReceipt } from '../../data/services/receiptOcr';
import { translateText } from '../../data/services/photoVision';
import { needsTranslation } from '../../domain/photoText';
import { parseReceipt } from '../../domain/receipt';
import { useTranslation } from '../../i18n';
import { useSaveOnLeave } from '../../shared/hooks/useSaveOnLeave';
import { runWithToast } from '../../shared/lib/runWithToast';
import { Button, confirmAction, toast } from '../../shared/ui';

const money = (n: number) => n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });

/**
 * 영수증 분석 (ADR-0012): [영수증 분석](누를 때만 밖으로) → 읽은 글(고칠 수 있음) → 품목·금액 표(볼 때 계산),
 * 품목 이름 한국어로. 사진 창 아래 설정 칸에서 (2026-12-23 나눔)
 */
export function ReceiptPanel({
  photo,
  currency,
}: {
  photo: PhotoRow;
  currency?: string | undefined;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(photo.text ?? '');
  const parsed = photo.text !== undefined ? parseReceipt(draft) : null;
  const sum = parsed?.lines.reduce((a, l) => a + l.price, 0) ?? 0;

  const saveDraft = () => {
    if (photo.text === undefined || busy || draft === photo.text) return;
    void runWithToast(
      () => photoRepo.setText(photo.id, draft, photo.textSource, true),
      t('common.failed'),
    );
  };
  useSaveOnLeave(saveDraft);

  /** 품목 이름을 한국어로 (2026-11-25, ADR-0012 추가): 사진은 보내지 않고 읽은 줄 글자만 */
  const translate = async (rows: NonNullable<PhotoRow['rows']>) => {
    const ko = await translateText(rows.map((r) => r.text));
    if (ko === 'limit') toast(t('photos.translateLimit'));
    else if (ko === 'unavailable') toast(t('photos.translateFailed'));
    else
      await photoRepo.setRows(
        photo.id,
        rows.map((r, i) => ({ ...r, ko: ko[i] ?? null })),
      );
  };

  const analyze = async () => {
    // 고친 글이 있으면 덮기 전에 묻는다 (2026-12-30)
    if (photo.textEdited || (photo.text !== undefined && draft !== photo.text)) {
      const sure = await confirmAction({
        title: t('photos.reanalyzeTitle'),
        message: t('photos.reanalyzeAsk'),
        ok: t('photos.reanalyze'),
        danger: true,
      });
      if (!sure) return;
    }
    setBusy(true);
    try {
      const r = await readReceipt(photo.blob, currency);
      // 화면 글을 먼저 — 저장이 끝나 표가 다시 그려질 때 빈 글로 계산되지 않게
      setDraft(r.text);
      await photoRepo.setText(photo.id, r.text, r.source);
      await photoRepo.setRows(photo.id, r.rows);
      if (needsTranslation(r.rows.map((x) => x.text))) await translate(r.rows);
    } catch {
      toast(t('photos.analyzeFailed'));
    } finally {
      setBusy(false);
    }
  };
  const rows = photo.rows;
  const untranslated =
    !!rows?.length && !rows.some((r) => r.ko) && needsTranslation(rows.map((r) => r.text));

  return (
    <div className="flex flex-col gap-4">
      {untranslated && (
        <Button
          variant="secondary"
          fullWidth
          loading={busy}
          onClick={() => {
            setBusy(true);
            void translate(rows)
              .catch(() => toast(t('photos.translateFailed')))
              .finally(() => setBusy(false));
          }}
        >
          {t('photos.translate')}
        </Button>
      )}

      {photo.text === undefined && (
        <div className="flex flex-col gap-1.5">
          <Button fullWidth loading={busy} onClick={() => void analyze()}>
            {busy ? t('photos.analyzing') : t('photos.analyze')}
          </Button>
          <p className="text-caption whitespace-pre-line text-fg-muted">
            {t('photos.analyzeNote')}
          </p>
        </div>
      )}

      {parsed && (
        <section aria-label={t('photos.items')} className="flex flex-col gap-2">
          <h4 className="flex items-baseline justify-between text-body-2 font-semibold">
            {t('photos.items')}
            {photo.textSource && (
              <span className="text-micro font-normal text-fg-muted">
                {t(`photos.source.${photo.textSource}`)}
              </span>
            )}
          </h4>
          {parsed.lines.length === 0 ? (
            <p className="text-caption whitespace-pre-line text-fg-muted">{t('photos.noLines')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
              {parsed.lines.map((l, i) => (
                <li key={i} className="flex items-baseline gap-3 px-3 py-2 text-body-2">
                  <span className="min-w-0 flex-1 break-words">{l.name}</span>
                  <span className="tabular shrink-0">{money(l.price)}</span>
                </li>
              ))}
              <li className="flex items-baseline gap-3 bg-bg-subtle px-3 py-2 text-body-2 font-semibold">
                <span className="flex-1">
                  {parsed.total !== null ? t('photos.total') : t('photos.sum')}
                </span>
                <span className="tabular">{money(parsed.total ?? sum)}</span>
              </li>
            </ul>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-caption font-medium text-fg-sub">{t('photos.text')}</span>
            <textarea
              value={draft}
              rows={6}
              maxLength={5000}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={saveDraft}
              className="rounded-btn border border-line bg-surface px-3 py-2 text-body-2"
            />
            <span className="text-micro text-fg-muted">{t('photos.textHint')}</span>
          </label>
          {/* 예전에 잘못 읽힌 영수증을 고친 인식으로 다시 읽기 (2026-11-12, 하루 20장에 포함) */}
          <Button
            variant="secondary"
            fullWidth
            loading={busy}
            leading={<RotateCcw aria-hidden="true" className="size-4" />}
            onClick={() => void analyze()}
          >
            {busy ? t('photos.analyzing') : t('photos.reanalyze')}
          </Button>
        </section>
      )}
    </div>
  );
}
