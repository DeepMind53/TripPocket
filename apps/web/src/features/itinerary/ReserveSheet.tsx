import type { ReserveLinks } from '@trippocket/shared';
import { Link2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  firstUrl,
  RESERVE_APPS,
  RESERVE_LOGO,
  reserveAppOf,
  reserveLink,
  withReserveLink,
} from '../../domain/reserveLinks';
import { useTranslation } from '../../i18n';
import { openMapLink } from '../../shared/lib/directions';
import { cn } from '../../shared/lib/cn';
import { BottomSheet, Button, IconButton, toast } from '../../shared/ui';

/**
 * 음식점 예약 앱 고르기 (실험실 "음식점 예약 앱", 2026-12-04).
 * 한 줄에 로고 버튼 셋 (네이버·캐치테이블·테이블링, 사용자 요청 2026-12-04) — 붙여 둔 가게 링크가 있으면 예약 화면을 바로
 * (테두리 강조), 없으면 가게 이름으로 찾기. onSave가 없으면(보기 전용) 링크 붙이기·빼기를 숨긴다
 */
export function ReserveSheet({
  open,
  onOpenChange,
  name,
  links,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 가게 이름 (찾기 검색어) */
  name: string;
  links: ReserveLinks | undefined;
  onSave?: ((links: ReserveLinks | undefined) => Promise<unknown>) | undefined;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const save = (next: ReserveLinks | undefined, done: string) => {
    onSave?.(next)
      .then(() => toast(done))
      .catch(() => toast(t('reserve.saveFailed')));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const url = firstUrl(text);
    const app = url ? reserveAppOf(url) : null;
    if (!url || !app) {
      toast(t('reserve.unknownLink'));
      return;
    }
    save(withReserveLink(links, app, url), t('reserve.saved', { app: t(`reserve.app.${app}`) }));
    setText('');
  };
  const saved = RESERVE_APPS.filter((app) => links?.[app]);
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('reserve.title')}
      description={name}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-4 pb-2">
        <ul className="grid grid-cols-3 gap-2">
          {RESERVE_APPS.map((app) => {
            const link = reserveLink(app, name, links, window.location.hostname);
            const direct = link.how === 'direct';
            const label = t(`reserve.app.${app}`);
            return (
              <li key={app}>
                <button
                  type="button"
                  aria-label={`${label}, ${t(`reserve.how.${link.how}`)}`}
                  onClick={() => openMapLink(link)}
                  className={cn(
                    'relative flex w-full flex-col items-center gap-1.5 rounded-card border px-1 py-3 active:bg-bg-subtle',
                    direct ? 'border-primary ring-1 ring-primary' : 'border-line bg-surface',
                  )}
                >
                  <img
                    src={RESERVE_LOGO[app]}
                    alt=""
                    width={40}
                    height={40}
                    className="size-10 rounded-[10px]"
                  />
                  <span className="text-caption font-medium">{label}</span>
                  {direct && (
                    <Link2
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 size-3.5 text-primary"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        {onSave && saved.length > 0 && (
          <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
            {saved.map((app) => {
              const label = t(`reserve.app.${app}`);
              return (
                <li key={app} className="flex items-center gap-2 pl-3">
                  <Link2 aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate text-body-2">
                    {t('reserve.savedLine', { app: label })}
                  </span>
                  <IconButton
                    label={t('reserve.remove', { app: label })}
                    icon={<X />}
                    onClick={() =>
                      save(withReserveLink(links, app, null), t('reserve.removed', { app: label }))
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
        {onSave && (
          <form onSubmit={submit} className="flex flex-col gap-2">
            <label htmlFor="reserve-link" className="text-body-2 font-medium">
              {t('reserve.linkLabel')}
            </label>
            <p className="text-caption whitespace-pre-line text-fg-muted">
              {t('reserve.linkHelp')}
            </p>
            <div className="flex gap-2">
              <input
                id="reserve-link"
                value={text}
                maxLength={1000}
                inputMode="url"
                onChange={(e) => setText(e.target.value)}
                placeholder="https://"
                className="h-11 min-w-0 flex-1 rounded-btn border border-line bg-surface px-3 text-body-2"
              />
              <Button type="submit" variant="secondary" disabled={!text.trim()}>
                {t('reserve.linkSave')}
              </Button>
            </div>
          </form>
        )}
      </div>
    </BottomSheet>
  );
}
