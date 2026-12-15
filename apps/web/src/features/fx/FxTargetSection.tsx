import { ArrowUpDown, BellRing, X } from 'lucide-react';
import { useState } from 'react';
import { loadFxTargets, putFxTarget, saveFxTargets } from '../../data/fxTargets';
import { useLab } from '../../data/labsStore';
import { useTranslation } from '../../i18n';
import { Button, toast } from '../../shared/ui';
import { fxTargetLabel, fxUnit } from './fxTargetLabel';

/**
 * 실험실 "환율 목표 알림" (2026-12-14): 환율 계산기 아래 — 고른 통화의 목표 환율(표시 단위당 원)과 이하·이상.
 * 앱을 열 때 FxTargetCheck가 확인한다. 목표 환율만 이 기기에 저장 (금액 저장 없음)
 */
export function FxTargetSection({
  currency,
  rate,
}: {
  currency: string;
  rate: number | undefined;
}) {
  const { t } = useTranslation();
  const on = useLab('fxTarget');
  const [list, setList] = useState(loadFxTargets);
  const [text, setText] = useState('');
  const [below, setBelow] = useState(true);
  if (!on || currency === 'KRW') return null;
  const unit = fxUnit(currency);
  const now = rate ? Math.round(rate * unit * 100) / 100 : null;
  const value = Number(text.replace(/,/g, ''));
  const save = () => {
    if (!(value > 0)) return;
    setList(putFxTarget({ currency, rate: value, below }));
    setText('');
    toast(t('labx.fxTargetSaved'));
  };
  return (
    <section
      aria-label={t('labx.fxTargetTitle')}
      className="flex flex-col gap-2 rounded-card border border-line p-3"
    >
      {/* 한 줄: 종 · 목표 환율 · 이하/이상 토글 · 저장 (2026-12-14 사용자 요청) */}
      <div className="flex items-center gap-2">
        <BellRing aria-hidden="true" className="size-5 shrink-0 text-fg-sub" />
        <input
          aria-label={t('labx.fxTargetUnit', { unit, code: currency })}
          inputMode="decimal"
          placeholder={now ? t('labx.fxTargetNow', { rate: now.toLocaleString('ko') }) : ''}
          value={text}
          onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, '').slice(0, 10))}
          className="tabular h-10 min-w-0 flex-1 rounded-btn border border-line bg-bg-subtle px-3 text-body-2 outline-none focus:border-primary"
        />
        <button
          type="button"
          aria-label={t('labx.fxTargetToggle', {
            dir: t(below ? 'labx.fxTargetBelow' : 'labx.fxTargetAbove'),
          })}
          onClick={() => setBelow((b) => !b)}
          // 이하는 빨강, 이상은 파랑 (2026-12-15 사용자 요청)
          className={`flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-body-2 font-medium ${
            below ? 'bg-danger/10 text-danger' : 'bg-primary-weak text-primary'
          }`}
        >
          {t(below ? 'labx.fxTargetBelow' : 'labx.fxTargetAbove')}
          <ArrowUpDown aria-hidden="true" className="size-3.5" />
        </button>
        <Button variant="secondary" disabled={!(value > 0)} onClick={save} className="shrink-0">
          {t('labx.fxTargetSave')}
        </Button>
      </div>
      {list.length > 0 && (
        <ul className="flex flex-col gap-1">
          {list.map((x) => {
            const label = fxTargetLabel(x.currency);
            return (
              <li key={x.currency} className="flex items-center justify-between gap-2 text-caption">
                <span className="tabular">
                  {t('labx.fxTargetRow', {
                    label,
                    rate: x.rate.toLocaleString('ko'),
                    dir: t(x.below ? 'labx.fxTargetBelow' : 'labx.fxTargetAbove'),
                  })}
                </span>
                <button
                  type="button"
                  aria-label={t('labx.fxTargetRemove', { label })}
                  className="grid size-9 place-items-center rounded-full text-fg-muted active:bg-bg-subtle"
                  onClick={() => {
                    const next = list.filter((y) => y.currency !== x.currency);
                    saveFxTargets(next);
                    setList(next);
                  }}
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
