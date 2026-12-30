import { parseBackup, type ParsedBackup } from '@trippocket/shared';
import { Download, History, ShieldCheck, ShieldAlert, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  backupFileName,
  backupFileNameAt,
  createBackup,
  deletedInFile,
  isForeignBackup,
  lastBackupAt,
  markBackedUp,
  photoStats,
  restoreBackup,
  type RestoreMode,
} from '../../data/services/backupService';
import { loadSettings } from '../../data/settingsStore';
import {
  listLocalBackups,
  localBackupName,
  readLocalBackup,
  saveLocalBackup,
  type LocalBackup,
} from '../../data/services/localBackups';
import { useTranslation } from '../../i18n';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import {
  BottomSheet,
  Button,
  confirmAction,
  RadioList,
  Switch,
  TopBar,
  toast,
} from '../../shared/ui';
import { formatBytes, formatSince, hasFolderPicker, openBackupFile, saveFile } from './backupUtils';
import { compareBackup } from '../../domain/backupPreview';
import { AUTO_BACKUP_KEY } from '../../data/services/autoTripBackup';
import { useStoredFlag } from '../../shared/hooks/useStoredFlag';
import { tripRepo } from '../../data/repositories/tripRepo';
import { formatPeriod } from '../../shared/lib/dateFormat';
import { ServerStorage } from './ServerStorage';

type Ok = Extract<ParsedBackup, { ok: true }>;

/** S-22 백업 · 복원 · 용량 (docs/06 §3) + 서버 저장 용량(2026-11-04) + 저장공간 보호 */
export function BackupPage() {
  const { t } = useTranslation();
  const [last, setLast] = useState<string | null>(null);
  const [usage, setUsage] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [parsed, setParsed] = useState<Ok | null>(null);
  // 여행이 끝나면 기기에 자동 백업 (docs/35 B20) — 기본 켬
  const [autoOn, setAutoOn] = useStoredFlag(AUTO_BACKUP_KEY, true);
  const [compare, setCompare] = useState<ReturnType<typeof compareBackup> | null>(null);
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [sheetOpen, setSheetOpen] = useRouteSheet('restore');
  const fileInput = useRef<HTMLInputElement>(null);
  const [recent, setRecent] = useState<LocalBackup[]>([]);
  // 사진도 넣기 (사용자 결정 2026-11-13) — 파일이 커지니 기본은 끔
  const [withPhotos, setWithPhotos] = useState(false);
  const [photos, setPhotos] = useState<{ count: number; bytes: number } | null>(null);

  useEffect(() => {
    // 화면을 떠난 뒤 늦게 온 값은 버린다. 저장공간 API는 브라우저에 따라 거절할 수 있어 조용히 넘긴다
    let alive = true;
    const keep =
      <T,>(set: (v: T) => void) =>
      (v: T) => {
        if (alive) set(v);
      };
    void lastBackupAt().then(keep(setLast));
    void photoStats().then(keep(setPhotos));
    void listLocalBackups().then(keep(setRecent));
    void navigator.storage
      ?.estimate?.()
      .then((e) => keep(setUsage)(e.usage ?? null))
      .catch(() => {});
    void navigator.storage
      ?.persisted?.()
      .then(keep(setPersisted))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  async function backup() {
    setBusy(true);
    try {
      const file = await createBackup({ photos: withPhotos });
      const json = JSON.stringify(file);
      const saved = await saveFile(backupFileName(file), json, t('backup.shareTitle'));
      if (saved) {
        // 이 기기에도 한 벌 (최근 5개) — 복원할 때 파일을 찾지 않아도 되게
        // 사진은 빼고 (사진은 이미 이 기기에 있고, 여러 벌이면 용량이 커진다)
        const { photos: _photos, ...rest } = file.data;
        void _photos;
        const kept = await saveLocalBackup(
          localBackupName(file.exportedAt),
          file.data.photos ? JSON.stringify({ ...file, data: rest }) : json,
        );
        setRecent(await listLocalBackups());
        // 내려받기는 취소돼도 알 수 없다 — 저장을 확인했거나 이 기기에 한 벌 있을 때만 백업한 날로 적는다
        if (saved === 'saved' || kept) await markBackedUp();
        setLast(await lastBackupAt());
        toast(t(saved === 'saved' ? 'backup.done' : 'backup.check'));
      }
    } catch {
      // 기기 DB 읽기·파일 저장이 실패해도 누른 결과 없이 끝나지 않게
      toast(t('backup.error.createFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    // 파일을 못 읽으면(클라우드 파일·권한) 아무 일도 없는 것처럼 보였다
    await preview(await file.text().catch(() => null));
  }

  /** PC는 저장했던 폴더에서 열리는 창, 휴대폰은 파일 고르기 */
  async function chooseFile() {
    // 휴대폰은 누른 그 자리에서 바로 열어야 한다 (기다리면 브라우저가 파일 창을 막음)
    if (!hasFolderPicker()) return fileInput.current?.click();
    const f = await openBackupFile(t('backup.shareTitle'));
    if (f === undefined) fileInput.current?.click();
    else if (f) await pick(f);
  }

  async function preview(text: string | null) {
    if (text === null) return toast(t('backup.error.notJson'));
    const result = parseBackup(text);
    if (!result.ok) {
      toast(t(`backup.error.${result.reason}`));
      return;
    }
    setParsed(result);
    setMode('merge');
    // 지금 기기와 비교 (docs/35 B12) — 못 읽어도 복원은 할 수 있게
    setCompare(
      compareBackup(
        result.data.trips as { id: string }[],
        await tripRepo.listForRestore().catch(() => []),
        await isForeignBackup(result).catch(() => false),
      ),
    );
    setSheetOpen(true);
  }

  async function restore() {
    if (!parsed) return;
    setBusy(true);
    try {
      // 지운 여행이 파일에 있으면 되살릴지 먼저 (2026-12-30)
      const ids = mode === 'replace' ? await deletedInFile(parsed) : [];
      const revive =
        ids.length > 0 &&
        (await confirmAction({
          title: t('backup.reviveTitle'),
          message: t('backup.reviveBody', { n: ids.length }),
          ok: t('backup.revive'),
          cancel: t('backup.reviveNo'),
        }));
      const { overPlaces } = await restoreBackup(parsed, mode, { ids, revive });
      // 복원한 설정을 화면에도 — 안 하면 다음에 설정을 바꿀 때 옛 설정 전체가 복원한 것을 덮는다
      await loadSettings();
      setSheetOpen(false);
      toast(overPlaces ? t('backup.overPlaces', { n: overPlaces }) : t('backup.restored'));
    } catch {
      toast(t('backup.error.failed'));
    } finally {
      setBusy(false);
    }
  }

  async function protect() {
    const ok = (await navigator.storage?.persist?.().catch(() => false)) ?? false;
    setPersisted(ok);
    toast(ok ? t('backup.protected') : t('backup.protectDenied'));
  }

  return (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      <TopBar title={t('backup.title')} backTo="/me" />
      <div className="flex flex-col gap-6 px-5 pt-2">
        <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <p className="text-body-2 whitespace-pre-line text-fg-sub">{t('backup.why')}</p>
          <p className="text-caption text-fg-muted" aria-live="polite">
            {t('backup.last')}: {last ? formatSince(last) : t('backup.never')}
          </p>
          {photos !== null && photos.count > 0 && (
            <div className="flex items-center gap-3">
              <label htmlFor="backup-photos" className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body-2 font-medium">{t('backup.photos')}</span>
                <span className="tabular text-caption whitespace-pre-line text-fg-muted">
                  {t('backup.photosDesc', { n: photos.count, size: formatBytes(photos.bytes) })}
                </span>
              </label>
              <Switch
                id="backup-photos"
                label={t('backup.photos')}
                checked={withPhotos}
                onCheckedChange={setWithPhotos}
              />
            </div>
          )}
          <div className="flex items-center gap-3">
            <label htmlFor="backup-auto" className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-body-2 font-medium">{t('backup.autoLabel')}</span>
              <span className="text-caption text-fg-muted">{t('backup.autoDesc')}</span>
            </label>
            <Switch
              id="backup-auto"
              label={t('backup.autoLabel')}
              checked={autoOn}
              onCheckedChange={setAutoOn}
            />
          </div>
          <Button size="lg" fullWidth loading={busy} onClick={() => void backup()}>
            <Download aria-hidden="true" className="size-5" />
            {t('backup.create')}
          </Button>
          <Button
            size="lg"
            variant="secondary"
            fullWidth
            disabled={busy}
            onClick={() => void chooseFile()}
          >
            <Upload aria-hidden="true" className="size-5" />
            {t('backup.restore')}
          </Button>
          <input
            ref={fileInput}
            type="file"
            // 안드로이드는 공유·다운로드로 저장한 백업을 text/plain·octet-stream으로 적어 JSON만 고르면 흐리게 보인다
            accept=".json,application/json,text/plain,application/octet-stream"
            aria-label={t('backup.restore')}
            className="hidden"
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {last && (
            // 휴대폰 파일 창에서 찾기 쉽게 마지막 파일 이름 (보통 다운로드 폴더)
            <p className="text-caption break-all text-fg-muted">
              {t('backup.lastFile', { name: backupFileNameAt(last) })}
            </p>
          )}
        </section>

        {recent.length > 0 && (
          <section
            aria-label={t('backup.recentTitle')}
            className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
          >
            <h2 className="flex items-center gap-1.5 text-body-1 font-semibold">
              <History aria-hidden="true" className="size-5 text-fg-sub" />
              {t('backup.recentTitle')}
            </h2>
            <p className="text-caption whitespace-pre-line text-fg-muted">
              {t('backup.recentNote')}
            </p>
            <ul className="flex flex-col divide-y divide-line">
              {recent.map((b) => (
                <li key={b.name}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void readLocalBackup(b.name).then(preview)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left"
                  >
                    <span className="tabular text-body-2">
                      {new Date(b.savedAt).toLocaleString('ko-KR', {
                        month: 'numeric',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      <span className="ml-2 text-caption text-fg-muted">{formatBytes(b.size)}</span>
                    </span>
                    <span className="text-body-2 font-semibold text-primary">
                      {t('backup.recentRestore')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ServerStorage />

        <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <h2 className="text-body-1 font-semibold">{t('backup.storage')}</h2>
          {usage !== null && (
            <p className="text-body-2 text-fg-sub">
              {t('backup.usage', { size: formatBytes(usage) })}
            </p>
          )}
          <div className="flex items-start gap-2">
            {persisted ? (
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
            ) : (
              <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
            )}
            <p className="text-body-2">
              {persisted ? t('backup.isProtected') : t('backup.notProtected')}
            </p>
          </div>
          {persisted === false && (
            <Button variant="secondary" onClick={() => void protect()}>
              {t('backup.protect')}
            </Button>
          )}
        </section>
      </div>

      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={t('backup.previewTitle')}
        footer={
          <Button
            size="lg"
            fullWidth
            loading={busy}
            variant={mode === 'replace' ? 'danger' : 'primary'}
            onClick={() => void restore()}
          >
            {mode === 'replace' ? t('backup.doReplace') : t('backup.doMerge')}
          </Button>
        }
      >
        {parsed && (
          <div className="flex flex-col gap-4">
            <p className="text-body-2 text-fg-sub">
              {t('backup.preview', {
                date: formatSince(parsed.exportedAt),
                trips: parsed.counts.trips,
                items: parsed.counts.items,
                bookings: parsed.counts.bookings,
              })}
              {parsed.photos.length > 0 && (
                <>
                  <br />
                  {t('backup.previewPhotos', { n: parsed.photos.length })}
                </>
              )}
            </p>
            {compare && compare.inFile.length > 0 && (
              <section aria-label={t('backup.previewTrips', { n: compare.inFile.length })}>
                <h3 className="mb-1 text-caption font-medium text-fg-muted">
                  {t('backup.previewTrips', { n: compare.inFile.length })}
                </h3>
                <ul className="flex max-h-40 flex-col overflow-y-auto rounded-card border border-line">
                  {compare.inFile.map((trip) => (
                    <li
                      key={trip.id}
                      className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 last:border-b-0"
                    >
                      <span className="min-w-0 truncate text-body-2">{trip.title}</span>
                      {trip.startDate && trip.endDate && (
                        <span className="tabular shrink-0 text-caption text-fg-muted">
                          {formatPeriod(trip.startDate, trip.endDate)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {mode === 'merge' && (
                  <p className="mt-1.5 text-caption whitespace-pre-line text-fg-sub">
                    {[
                      compare.added.length > 0 &&
                        t('backup.previewAdded', { n: compare.added.length }),
                      compare.deleted.length > 0 &&
                        t('backup.previewDeleted', { n: compare.deleted.length }),
                    ]
                      .filter(Boolean)
                      .join('\n')}
                  </p>
                )}
              </section>
            )}
            {parsed.skipped > 0 && (
              <p role="status" className="text-caption text-warning">
                {t('backup.skipped', { n: parsed.skipped })}
              </p>
            )}
            {compare && mode === 'replace' && compare.onlyHere.length > 0 && (
              <p
                role="alert"
                className="text-caption font-semibold whitespace-pre-line text-danger"
              >
                {t('backup.previewOnlyHere', { n: compare.onlyHere.length })}
                <span className="block font-normal">
                  {compare.onlyHere.map((trip) => trip.title).join(', ')}
                </span>
              </p>
            )}
            <RadioList
              label={t('backup.mode')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'merge', label: t('backup.merge'), description: t('backup.mergeDesc') },
                {
                  value: 'replace',
                  label: t('backup.replace'),
                  description: t('backup.replaceDesc'),
                },
              ]}
            />
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
