import type { Trip } from '@trippocket/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { cloneTrip } from '../../data/services/cloneTrip';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { BottomSheet, Button, Switch, toast } from '../../shared/ui';

/** 여행 복제 시트 (실험실 "여행 복제", docs/35 B19①) — 새 이름·시작일, 가져올 것(일정·준비물·예약) */
export function CloneTripSheet({
  trip,
  open,
  onOpenChange,
}: {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [title, setTitle] = useState(trip.title);
  const [startDate, setStartDate] = useState(trip.startDate);
  const [what, setWhat] = useState({ items: true, checklist: true, bookings: false });
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    void runWithToast(async () => {
      const made = await cloneTrip(trip, { title, startDate, ...what });
      toast(t('cloneTrip.done'));
      onOpenChange(false);
      void navigate(`/trips/${made.id}/plan`);
    }, t('common.failed')).finally(() => setBusy(false));
  };
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('cloneTrip.title')}
      footer={
        <Button size="lg" fullWidth loading={busy} disabled={!startDate} onClick={run}>
          {t('cloneTrip.run')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-fg-sub">{t('cloneTrip.name')}</span>
          <input
            value={title}
            maxLength={60}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11 rounded-btn border border-line bg-surface px-3 text-body-1"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-fg-sub">{t('cloneTrip.start')}</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="tabular h-11 rounded-btn border border-line bg-surface px-3 text-body-1"
          />
        </label>
        <ul className="flex flex-col gap-3">
          {(['items', 'checklist', 'bookings'] as const).map((k) => (
            <li key={k} className="flex items-center justify-between">
              <span className="text-body-2">{t(`cloneTrip.${k}`)}</span>
              <Switch
                label={t(`cloneTrip.${k}`)}
                checked={what[k]}
                onCheckedChange={(on) => setWhat((w) => ({ ...w, [k]: on }))}
              />
            </li>
          ))}
        </ul>
      </div>
    </BottomSheet>
  );
}
