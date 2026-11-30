import { ChevronDown, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { SOUND_HELP_STEPS, soundHelpKind } from '../../domain/soundHelp';
import { useTranslation, type TKey } from '../../i18n';

/**
 * "소리가 안 들려요" 펼침 안내 (2026-11-30 사용자 요청): 갤럭시 크롬에서 사이트 소리 차단이 켜져 있으면
 * 재생은 되는데 들리지 않는다. 웹은 그 설정을 읽거나 풀 수 없어서, 지금 기기·브라우저에 맞는 푸는 방법을 보여 준다
 */
export function SoundHelp({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const kind = soundHelpKind(
    typeof navigator === 'undefined' ? '' : navigator.userAgent,
    typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints,
  );
  const steps = Array.from({ length: SOUND_HELP_STEPS[kind] }, (_, i) =>
    // 단계 수는 SOUND_HELP_STEPS와 문구가 맞는지 domain/soundHelp.test.ts가 검사
    t(`phrases.soundHelp.${kind}.s${i + 1}` as TKey),
  );
  return (
    <div data-sound-help={kind} className={`flex flex-col ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 items-center justify-center gap-1.5 self-center px-3 text-caption font-semibold text-fg-sub"
      >
        <VolumeX aria-hidden="true" className="size-4" />
        {t('phrases.soundHelp.button')}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="flex flex-col gap-2 rounded-card bg-bg-subtle px-4 py-3 text-left">
          <p className="text-caption whitespace-pre-line text-fg-muted">
            {t('phrases.soundHelp.lead', { where: t(`phrases.soundHelp.${kind}.name`) })}
          </p>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-body-2">
            {steps.map((s) => (
              <li key={s} className="whitespace-pre-line">
                {s}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
