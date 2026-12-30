import type { ChecklistItem } from '@trippocket/shared';
import { Check, Trash2, Users } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { isSubmitEnter } from '../../shared/lib/keys';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { runWithToast } from '../../shared/lib/runWithToast';
import { Button, IconButton, snackbar, toast } from '../../shared/ui';

/**
 * 필수 항목 직접 추가 (사용자 요청 2026-12-03): 내 목록에만 저장·체크.
 * [공유]를 켜면 일행 목록에도 한 부씩 생기고, 그 뒤 체크·이름·삭제는 사람마다 따로
 */
export function CustomEssentials({ tripId, items }: { tripId: string; items: ChecklistItem[] }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    // 저장된 뒤에 비운다 — 실패하면 쓴 글이 남아 다시 누를 수 있게
    void runWithToast(async () => {
      await checklistRepo.addCustomEssential(tripId, v);
      setText((cur) => (cur.trim() === v ? '' : cur));
    }, t('form.failed'));
  };
  return (
    <section aria-label={t('essentials.custom.title')} className="flex flex-col gap-2">
      <h2 className="text-body-1 font-semibold">{t('essentials.custom.title')}</h2>
      <p className="px-1 text-caption whitespace-pre-line text-fg-muted">
        {t('essentials.custom.desc')}
      </p>
      {items.length > 0 && (
        <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
          {items.map((item) => (
            <CustomLine key={item.id} item={item} />
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex gap-2">
        <input
          id="essential-new"
          value={text}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
          aria-label={t('essentials.custom.input')}
          placeholder={t('essentials.custom.placeholder')}
          className="h-11 min-w-0 flex-1 rounded-btn border border-line bg-surface px-3 text-body-2"
        />
        <Button type="submit" variant="secondary" disabled={!text.trim()}>
          {t('essentials.custom.add')}
        </Button>
      </form>
    </section>
  );
}

function CustomLine({ item }: { item: ChecklistItem }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<string | null>(null);
  // Enter·Esc로 끝낸 뒤 칸이 사라지며 blur가 한 번 더 와도 다시 저장하지 않게 (Esc는 취소)
  const finished = useRef(false);
  const shared = item.shared === true;
  const start = () => {
    finished.current = false;
    setEditing(item.text);
  };
  const save = () => {
    if (finished.current) return;
    finished.current = true;
    const next = editing;
    if (next === null || !next.trim() || next.trim() === item.text) return setEditing(null);
    void checklistRepo.renameItem(item.id, next).then(
      () => setEditing(null),
      () => {
        finished.current = false;
        toast(t('form.failed'));
      },
    );
  };
  const cancel = () => {
    finished.current = true;
    setEditing(null);
  };
  return (
    <li className="flex items-center gap-2 px-3 py-1.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={item.checked}
        aria-label={item.text}
        onClick={() => void checklistRepo.setChecked(item.id, !item.checked)}
        className="-my-1.5 -ml-2.5 grid size-11 shrink-0 place-items-center"
      >
        <span
          className={cn(
            'grid size-6 place-items-center rounded-chip border-2',
            item.checked ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface',
          )}
        >
          {item.checked && <Check aria-hidden="true" className="size-4" strokeWidth={3} />}
        </span>
      </button>
      {editing !== null ? (
        <input
          // 이름 고치기: 누른 칸에서 바로 (Enter·칸 밖 누르면 저장, Esc 취소)
          autoFocus
          value={editing}
          maxLength={100}
          aria-label={t('essentials.custom.rename', { name: item.text })}
          onChange={(e) => setEditing(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (isSubmitEnter(e)) save();
            if (e.key === 'Escape') cancel();
          }}
          className="h-10 min-w-0 flex-1 rounded-btn border border-line bg-surface px-2 text-body-2"
        />
      ) : (
        <button
          type="button"
          onClick={start}
          aria-label={t('essentials.custom.rename', { name: item.text })}
          className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center text-left"
        >
          <span
            className={cn(
              'text-body-2 font-semibold break-words',
              item.checked && 'text-fg-sub line-through',
            )}
          >
            {item.text}
          </span>
          {item.sourceId && (
            <span className="text-micro text-fg-muted">{t('essentials.custom.fromOthers')}</span>
          )}
        </button>
      )}
      <button
        type="button"
        aria-pressed={shared}
        aria-label={t('essentials.custom.shareOf', { name: item.text })}
        onClick={() => {
          void checklistRepo
            .shareEssential(item.id, !shared)
            .then(() =>
              snackbar(t(shared ? 'essentials.custom.unshared' : 'essentials.custom.shared')),
            );
        }}
        className={cn(
          'flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-caption font-medium',
          shared ? 'bg-primary-weak text-primary' : 'bg-bg-subtle text-fg-sub',
        )}
      >
        <Users aria-hidden="true" className="size-4" />
        {t(shared ? 'essentials.custom.sharing' : 'essentials.custom.share')}
      </button>
      <IconButton
        label={t('essentials.custom.delete', { name: item.text })}
        icon={<Trash2 />}
        className="-mr-2"
        onClick={() => {
          void checklistRepo.softDelete(item.id).then(() =>
            snackbar(t('essentials.custom.deleted'), {
              label: t('common.undo'),
              onAction: () => void checklistRepo.restore(item.id),
            }),
          );
        }}
      />
    </li>
  );
}
