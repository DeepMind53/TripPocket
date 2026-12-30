import { PenLine } from 'lucide-react';
import { useState } from 'react';
import { dayNoteRepo } from '../../data/repositories/dayNoteRepo';
import { DAY_NOTE_MAX } from '../../domain/dayNotes';
import { useTranslation } from '../../i18n';
import { useSaveOnLeave } from '../../shared/hooks/useSaveOnLeave';
import { isSubmitEnter } from '../../shared/lib/keys';
import { runWithToast } from '../../shared/lib/runWithToast';

/**
 * 하루 한 줄 기록 (실험실 dayNote, 2026-11-10): 오늘·지난 날 일정 아래 한 줄. 저장 버튼 없이 칸을 벗어나면 저장
 * (docs/12 §3.1 즉시 적용). 내 기록이라 계정마다 따로 (2026-11-25, dayNoteRepo). 다른 기기에서 바뀌면 고치는 중이 아닐 때만 새 글로
 */
export function DayNoteField({
  tripId,
  date,
  saved,
}: {
  tripId: string;
  date: string;
  saved: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(saved);
  // 저장된 글이 바뀌었을 때 고치던 글을 버리지 않는다 (전에는 칸을 새로 그려 쓰던 글이 사라졌다)
  const [base, setBase] = useState(saved);
  if (base !== saved) {
    setBase(saved);
    if (text.trim() === base) setText(saved);
  }
  const save = () => {
    if (text.trim() === saved) return;
    void runWithToast(() => dayNoteRepo.set(tripId, date, text), t('common.failed'));
  };
  useSaveOnLeave(save);
  return (
    <label className="flex items-center gap-2 px-3">
      <PenLine aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
      <span className="sr-only">{t('dayNote.label')}</span>
      <input
        type="text"
        value={text}
        // 두 기기 글을 이어 보이면 한 줄 한도보다 길 수 있다
        maxLength={Math.max(DAY_NOTE_MAX, saved.length)}
        enterKeyHint="done"
        placeholder={t('dayNote.placeholder')}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (isSubmitEnter(e)) e.currentTarget.blur();
        }}
        className="h-11 min-w-0 flex-1 bg-transparent text-body-2 outline-none placeholder:text-fg-muted"
      />
    </label>
  );
}
