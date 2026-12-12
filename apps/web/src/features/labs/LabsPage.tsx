import { FlaskConical, TestTube2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { LABS, setLab, useLab, type LabId } from '../../data/labsStore';
import { useTranslation } from '../../i18n';
import { BottomSheet, Button, Switch, toast, TopBar } from '../../shared/ui';
import { FeaturePreview } from '../common/FeaturePreview';
import { hasPreview } from '../common/previewIds';

/** 마이 → 실험실: 정식 기능 전에 시험해 보는 기능 켜기/끄기 (이 기기에만 저장) */
export function LabsPage() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      <TopBar title={t('labs.title')} backTo="/me" />
      <div className="flex flex-col gap-4 px-5 pt-2">
        <p className="flex items-start gap-2 rounded-card bg-bg-subtle p-3 text-caption text-fg-sub">
          <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
          {t('labs.desc')}
        </p>
        {(LABS as readonly string[]).length === 0 ? (
          <p className="rounded-card border border-line px-4 py-6 text-center text-body-2 whitespace-pre-line text-fg-muted">
            {t('labs.none')}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line">
            {LABS.map((id, i) => (
              <LabRow key={id} id={id} n={i + 1} />
            ))}
          </ul>
        )}
        <SampleTest />
      </div>
    </div>
  );
}

/** n: 목록 번호 (1부터) — 켠 것을 말하거나 고르기 쉽게 (사용자 요청 2026-12-05) */
function LabRow({ id, n }: { id: LabId; n: number }) {
  const { t } = useTranslation();
  const on = useLab(id);
  const inputId = `lab-${id}`;
  const [preview, setPreview] = useState(false);
  const name = t(`labs.item.${id}.name`);
  return (
    <li className="flex items-center gap-2 bg-surface px-4 py-3">
      <label htmlFor={inputId} className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-2 font-medium">
          {/* 번호는 보기용 — 스위치·샘플 이름은 그대로 */}
          <span aria-hidden="true" className="tabular mr-1.5 text-fg-muted">
            {n}.
          </span>
          {name}
        </span>
        <span className="text-caption text-fg-muted">{t(`labs.item.${id}.desc`)}</span>
      </label>
      {/* 켜기 전에 바로 보는 미리보기 (사용자 요청 2026-10-27) */}
      {hasPreview(id) && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setPreview(true)}
          aria-label={t('labs.previewOf', { name })}
        >
          {t('labs.preview')}
        </Button>
      )}
      <Switch id={inputId} checked={on} onCheckedChange={(v) => setLab(id, v)} />
      <BottomSheet open={preview} onOpenChange={setPreview} title={t('labs.previewOf', { name })}>
        <div className="flex flex-col gap-3 pb-2">
          {hasPreview(id) && <FeaturePreview id={id} />}
          <Button
            fullWidth
            variant={on ? 'secondary' : 'primary'}
            onClick={() => {
              setLab(id, !on);
              setPreview(false);
            }}
          >
            {on ? t('labs.turnOff') : t('labs.turnOn')}
          </Button>
        </div>
      </BottomSheet>
    </li>
  );
}

/**
 * 샘플 테스트: 오사카·교토(오늘)·제주(오늘)·타이베이(6일 뒤)·지난 부산 샘플과 저장 장소를 만든다 (data/labSample.ts)
 * (사용자 요청 2026-10-26, 2026-11-03 모든 사용자 · 24시간 뒤 자동 삭제). 샘플 코드는 누를 때만 불러온다
 */
function SampleTest() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <section aria-label={t('labs.sample.title')} className="flex flex-col gap-2 pt-2">
      <h2 className="text-caption font-medium text-fg-muted">{t('labs.sample.title')}</h2>
      <p className="text-caption text-fg-muted">{t('labs.sample.desc')}</p>
      <Button
        fullWidth
        disabled={busy}
        leading={<TestTube2 aria-hidden="true" className="size-[18px]" />}
        onClick={() => {
          setBusy(true);
          void import('../../data/labSample')
            .then((m) => m.createLabSample())
            .then((id) => {
              toast(t('labs.sample.created'));
              void navigate(`/trips/${id}/plan`);
            })
            // 오프라인에서 코드를 못 받았거나 저장에 실패하면 알린다
            .catch(() => toast(t('common.failed')))
            .finally(() => setBusy(false));
        }}
      >
        {t('labs.sample.create')}
      </Button>
      <Button
        variant="ghost"
        fullWidth
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void import('../../data/labSample')
            .then((m) => m.removeLabSample())
            .then((n) => toast(t('labs.sample.removed', { n })))
            .catch(() => toast(t('common.failed')))
            .finally(() => setBusy(false));
        }}
      >
        {t('labs.sample.remove')}
      </Button>
    </section>
  );
}
