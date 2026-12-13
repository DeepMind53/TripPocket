import { parseTypedTime } from '@trippocket/shared';
import { Clock } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from '../../i18n';
import { cn } from '../lib/cn';

const digits = (s: string) => s.replace(/\D/g, '');
const pad = (s: string) => s.padStart(2, '0');
const split = (v: string) => (v ? [v.slice(0, 2), v.slice(3, 5)] : ['', '']);

/**
 * 시간 입력: 시·분 칸을 따로 (사용자 요청 2026-12-07) — 시를 누르면 시만, 분을 누르면 분만 고친다.
 * 시를 다 치면(두 자리, 3~9 한 자리) 분 칸으로 넘어간다. "0930"·"9:30"처럼 한 번에 쳐도 알아본다.
 * 치는 동안 오른쪽에 [확인] (숫자 자판엔 완료 키가 없어서), 시계 버튼으로도 고른다 (2026-10-24).
 * 값은 언제나 "HH:mm" 또는 빈 문자열. 시만 치면 분은 00
 */
export function TimeInput({
  id,
  value,
  onChange,
  step,
  className,
  size = 'md',
  label,
}: {
  /** sm = 시트 머리글 등 좁은 자리 (높이 40) */
  size?: 'sm' | 'md';
  /** 보이는 라벨이 없을 때 읽어 줄 이름 (시 칸) */
  label?: string;
  /** 시 칸의 id — 바깥 <label htmlFor>가 시 칸을 가리킨다 */
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** 시계로 고를 때 간격 (초) */
  step?: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const [h, setH] = useState(() => split(value)[0]!);
  const [m, setM] = useState(() => split(value)[1]!);
  const [editing, setEditing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const minute = useRef<HTMLInputElement>(null);
  // 같은 이벤트 안(시를 다 쳐 분 칸으로 옮기며 시 칸이 닫힐 때)에도 최신 칸 값을 보도록 — 이벤트에서만 읽는다
  const now = useRef({ h, m });
  const setHour = (v: string) => {
    now.current.h = v;
    setH(v);
  };
  const setMin = (v: string) => {
    now.current.m = v;
    setM(v);
  };
  // 바깥에서 값이 바뀌면(시계로 고름·초기화) 칸도 맞춘다 (렌더 중 맞추기 — effect 없이)
  const [seen, setSeen] = useState(value);
  // 마지막으로 올린 값 — 저장이 돌아오기 전에 또 고쳐도(적고 바로 지우기) 빠뜨리지 않게 바깥 값 대신 이것과 비교
  const [sent, setSent] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setSent(value);
    // 치는 동안엔 덮지 않는다 — 저장이 늦게 돌아와 치던 칸을 되돌리지 않게
    if (!editing) {
      const [nh, nm] = split(value);
      setH(nh!);
      setM(nm!);
    }
  }

  const emit = (v: string) => {
    if (v === sent) return;
    setSent(v);
    onChange(v);
  };
  /** 두 칸 → 값 (시가 없거나 틀리면 아직 올리지 않음) */
  const commit = (hh: string, mm: string) => {
    // 시를 비우면 시간을 지운다 (분만으로는 시각이 아님)
    if (!hh) return emit('');
    const hn = Number(hh);
    const mn = mm ? Number(mm) : 0;
    if (!hh || hn > 23 || mn > 59) return;
    emit(`${pad(String(hn))}:${pad(String(mn))}`);
  };
  /** "0930"·"9:30"을 한 칸에 한 번에 친 경우 */
  const whole = (s: string) => {
    if (!/[:.시h]/.test(s) && digits(s).length <= 2) return false;
    const parsed = parseTypedTime(s);
    if (!parsed) return false;
    const [nh, nm] = split(parsed);
    setHour(nh!);
    setMin(nm!);
    emit(parsed);
    return true;
  };

  const box = size === 'sm' ? 'h-10 text-body-2' : 'h-12 text-body-1';
  const field =
    'tabular h-full w-[2.4ch] min-w-9 bg-transparent text-center outline-none placeholder:text-fg-muted';
  return (
    <div
      className={cn('relative flex items-center rounded-btn bg-bg-subtle pl-2', box, className)}
      onFocus={() => {
        // 칸에 들어올 때 지금 보이는 값으로 맞춘다 (바깥에서 바뀐 값 포함)
        if (!editing) now.current = { h, m };
        setEditing(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEditing(false);
      }}
    >
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder={t('time.hour')}
        aria-label={label}
        value={h}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const s = e.currentTarget.value;
          if (whole(s)) return;
          const d = digits(s).slice(0, 2);
          setHour(d);
          // 한 자리 0~2는 아직 덜 친 시 (1 → 1x) — 다 친 뒤나 칸을 벗어날 때 올린다
          if (d.length === 2 || (d.length === 1 && Number(d) > 2) || !d) commit(d, now.current.m);
          // 두 자리거나 3~9 한 자리면 시는 끝 → 분 칸으로
          if (d.length === 2 || (d.length === 1 && Number(d) > 2)) minute.current?.focus();
        }}
        onBlur={() => {
          const { h, m } = now.current;
          if (!h) {
            setMin('');
            return emit('');
          }
          // 24 넘는 시는 원래 값으로
          if (Number(h) > 23) return setHour(split(value)[0]!);
          setHour(pad(h));
          if (!m) setMin('00');
          commit(h, m);
        }}
        className={field}
      />
      {/* ":"·[확인] 글자는 CSS로 — 바깥 <label> 안에 있어도 라벨 이름("시작")에 섞이지 않게 */}
      <span aria-hidden="true" className="px-0.5 text-fg-muted before:content-[':']" />
      <input
        ref={minute}
        inputMode="numeric"
        autoComplete="off"
        placeholder={t('time.minute')}
        aria-label={label ? `${label} ${t('time.minute')}` : t('time.minute')}
        data-time-minute=""
        value={m}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const s = e.currentTarget.value;
          if (/[:.시h]/.test(s) && whole(s)) return;
          const d = digits(s).slice(0, 2);
          setMin(d);
          // 분은 두 자리를 다 치면 (한 자리는 칸을 벗어날 때)
          if (d.length === 2 || !d) commit(now.current.h, d);
        }}
        onBlur={() => {
          const { h, m } = now.current;
          if (!m) return h && setMin('00');
          if (Number(m) > 59) return setMin(split(value)[1]!);
          setMin(pad(m));
          commit(h, m);
        }}
        className={field}
      />
      <span className="flex-1" />
      {editing ? (
        // 누르는 동안 칸에서 포커스가 빠져 버튼이 사라지지 않게 pointerdown은 막고, 누르면 칸을 닫는다
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => (document.activeElement as HTMLElement | null)?.blur()}
          aria-label={t('time.done')}
          data-label={t('time.done')}
          className="mr-1 h-8 shrink-0 rounded-full bg-primary px-3 text-caption font-semibold text-on-primary before:content-[attr(data-label)]"
        />
      ) : (
        <button
          type="button"
          aria-label={t('time.pick')}
          onClick={() => {
            const el = picker.current;
            if (!el) return;
            try {
              el.showPicker();
            } catch {
              el.focus();
            }
          }}
          className={cn(
            'grid h-full shrink-0 place-items-center text-fg-muted',
            size === 'sm' ? 'w-9' : 'w-11',
          )}
        >
          <Clock aria-hidden="true" className="size-5" />
        </button>
      )}
      {/* 시계 고르기용 (보이지 않음) */}
      <input
        ref={picker}
        type="time"
        tabIndex={-1}
        aria-hidden="true"
        step={step}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        className="pointer-events-none absolute right-0 bottom-0 size-px opacity-0"
      />
    </div>
  );
}
