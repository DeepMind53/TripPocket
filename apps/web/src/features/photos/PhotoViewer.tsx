import { useEffect, useMemo } from 'react';
import { tripPhotoUrl } from '../../data/api/tripPhotos';
import { useTranslation } from '../../i18n';
import { BottomSheet } from '../../shared/ui';
import { LocalPhotoPanel } from './LocalPhotoPanel';
import { MemberPhotoPanel } from './MemberPhotoPanel';
import { entryOf, type PhotoEntry } from './photoEntry';
import { PhotoStage } from './PhotoStage';
import { TranslatedPhoto } from './TranslatedPhoto';

/**
 * 사진 크게 보기 (ADR-0012 → 2026-12-23 사용자 요청 새 모습): 위는 사진(좌우로 밀거나 화살표로 넘기기),
 * 아래는 설정 칸 — 내 사진은 붙은 일정·멤버와 공유·종류·영수증 분석·저장·지우기, 멤버 사진은 저장·숨기기
 */
export function PhotoViewer({
  entries,
  index,
  onIndex,
  currencyOf,
  onClose,
}: {
  entries: readonly PhotoEntry[];
  index: number;
  onIndex: (i: number) => void;
  currencyOf?: (tripId: string) => string | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const entry = entries[Math.min(index, entries.length - 1)];
  const local = entry?.kind === 'local' ? entry.row : null;
  // 크게 볼 때는 원본 (목록은 축소판)
  const id = entry ? entryOf.id(entry) : '';
  const blob = local?.blob;
  const url = useMemo(
    () => (blob ? URL.createObjectURL(blob) : id ? tripPhotoUrl(id) : ''),
    [id, blob],
  );
  useEffect(() => () => void (blob && URL.revokeObjectURL(url)), [url, blob]);
  if (!entry) return null;
  const n = entries.length;
  const go = (d: -1 | 1) => onIndex((index + d + n) % n);
  const rows = local?.rows;

  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t(local?.kind === 'receipt' ? 'photos.receipt' : 'photos.photo')}
      {...(n > 1 ? { description: t('photoShare.pos', { i: index + 1, n }) } : {})}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-4 pb-2">
        <PhotoStage n={n} onGo={go}>
          {rows?.some((r) => r.box && r.ko) ? (
            <TranslatedPhoto url={url} lines={rows} />
          ) : (
            <img
              src={url}
              alt=""
              draggable={false}
              className="mx-auto max-h-[50dvh] w-full object-contain"
            />
          )}
        </PhotoStage>
        {local ? (
          <LocalPhotoPanel
            key={local.id}
            photo={local}
            currency={currencyOf?.(local.tripId)}
            onClose={onClose}
          />
        ) : entry.kind === 'remote' ? (
          <MemberPhotoPanel key={entry.r.id} photo={entry.r} onClose={onClose} />
        ) : null}
      </div>
    </BottomSheet>
  );
}
