import type { ChecklistItem } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { isSubmitEnter } from '../../shared/lib/keys';
import { shareApi } from '../../data/api/share';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { useTranslation } from '../../i18n';
import { BottomSheet, Button } from '../../shared/ui';

/**
 * 실험실 "준비물 담당" (2026-12-14): 저장한 준비물마다 챙길 사람. 고를 이름 = 나 + 일행 별명(함께 쓰는 여행이면) +
 * 이미 적은 이름 + 직접 더한 이름. 이름만 준비물에 저장(동기화)
 */
export function AssigneeSheet({
  open,
  onOpenChange,
  tripId,
  items,
  shared,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  items: readonly ChecklistItem[];
  /** 함께 쓰는 사람이 있는 여행 — 일행 별명을 불러온다 */
  shared: boolean;
}) {
  const { t } = useTranslation();
  const me = t('labx.assignMe');
  const [members, setMembers] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  useEffect(() => {
    if (!open || !shared) return;
    let alive = true;
    void shareApi.members(tripId).then((r) => {
      if (alive && r.ok) setMembers(r.data.members.filter((m) => !m.me).map((m) => m.nickname));
    });
    return () => {
      alive = false;
    };
  }, [open, shared, tripId]);
  const names = [
    ...new Set([
      me,
      ...members,
      ...items.map((i) => i.assignee).filter((a): a is string => !!a),
      ...added,
    ]),
  ];
  const counts = names
    .map((name) => ({ name, n: items.filter((i) => i.assignee === name).length }))
    .filter((c) => c.n > 0);
  const addName = () => {
    const n = draft.trim().slice(0, 20);
    if (n) setAdded((a) => [...a, n]);
    setDraft('');
  };
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('labx.assignButton')}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-4">
        {counts.length > 0 && (
          <p aria-live="polite" className="text-body-2 font-semibold">
            {counts.map((c) => t('labx.assignCount', c)).join(', ')}
          </p>
        )}
        <div className="flex gap-2">
          <input
            aria-label={t('labx.assignOther')}
            placeholder={t('labx.assignOther')}
            maxLength={20}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => isSubmitEnter(e) && addName()}
            className="h-11 min-w-0 flex-1 rounded-btn border border-line bg-bg-subtle px-3 text-body-1 outline-none focus:border-primary"
          />
          <Button variant="secondary" onClick={addName} disabled={!draft.trim()}>
            {t('labx.assignAdd')}
          </Button>
        </div>
        {items.length === 0 ? (
          <p className="text-body-2 text-fg-muted">{t('labx.bagNoItems')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {items.map((i) => (
              <li key={i.id} className="flex min-h-12 items-center gap-3">
                <span className="min-w-0 flex-1 truncate text-body-2">{i.text}</span>
                <select
                  aria-label={t('labx.assignOf', { name: i.text })}
                  value={i.assignee ?? ''}
                  onChange={(e) =>
                    void checklistRepo.setAssignee(i.id, e.target.value || undefined)
                  }
                  className="h-10 max-w-36 rounded-btn border border-line bg-bg-subtle px-2 text-body-2"
                >
                  <option value="">{t('labx.assignNone')}</option>
                  {names.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        )}
      </div>
    </BottomSheet>
  );
}
