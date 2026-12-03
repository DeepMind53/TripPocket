import type { ReserveLinks } from '@trippocket/shared';
import { ExternalLink, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  firstUrl,
  RESERVE_APPS,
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
 * 네이버 예약·캐치테이블·테이블링 — 붙여 둔 가게 링크가 있으면 예약 화면을 바로, 없으면 이름으로 찾기.
 * onSave가 없으면(보기 전용) 링크 붙이기를 숨긴다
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
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('reserve.title')}
      description={name}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-4 pb-2">
        <ul className="flex flex-col gap-2">
          {RESERVE_APPS.map((app) => {
            const link = reserveLink(app, name, links, window.location.hostname);
            const direct = link.how === 'direct';
            const label = t(`reserve.app.${app}`);
            return (
              <li key={app} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openMapLink(link)}
                  className={cn(
                    'flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-card border px-4 text-left',
                    direct ? 'border-primary bg-primary-weak/40' : 'border-line bg-surface',
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body-1 font-medium">{label}</span>
                    <span className={cn('text-caption', direct ? 'text-primary' : 'text-fg-muted')}>
                      {t(`reserve.how.${link.how}`)}
                    </span>
                  </span>
                  <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-fg-sub" />
                </button>
                {direct && onSave && (
                  <IconButton
                    label={t('reserve.remove', { app: label })}
                    icon={<X />}
                    onClick={() =>
                      save(withReserveLink(links, app, null), t('reserve.removed', { app: label }))
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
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
