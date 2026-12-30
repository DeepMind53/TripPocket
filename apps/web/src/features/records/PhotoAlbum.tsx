import { addDays, COUNTRY_CURRENCY, getTripDays, todayIn } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { Tags } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../data/authStore';
import type { PhotoRow } from '../../data/db';
import { useTrips } from '../../data/hooks';
import { itemRepo } from '../../data/repositories/itemRepo';
import { photoRepo } from '../../data/repositories/photoRepo';
import { photoNames } from '../../data/services/photoVision';
import {
  movePhoto,
  removePhoto,
  setPhotoKind,
  sharePhoto,
  unsharePhoto,
} from '../../data/services/photoShare';
import { groupPhotos } from '../../domain/photoGroups';
import { PHOTO_TAGS, photoTag, type PhotoTag } from '../../domain/photoTags';
import { useTranslation } from '../../i18n';
import { Button, Chip, confirmDelete, ScrollRow, toast } from '../../shared/ui';
import { entryOf, mergeEntries, type PhotoEntry } from '../photos/photoEntry';
import { PhotoThumb } from '../photos/PhotoThumb';
import { PhotoViewer } from '../photos/PhotoViewer';
import { forgetRemotePhotos, useRemotePhotos } from '../photos/useRemotePhotos';
import { PhotoAlbumTrips, type AlbumPhoto } from './PhotoAlbumTrips';
import { PhotoSelectBar } from './PhotoSelectBar';

const AttachPickSheet = lazy(() =>
  import('../photos/AttachPickSheet').then((m) => ({ default: m.AttachPickSheet })),
);
const TripPhotosSaveSheet = lazy(() =>
  import('../photos/TripPhotosSaveSheet').then((m) => ({ default: m.TripPhotosSaveSheet })),
);

type Filter = PhotoTag | 'trips' | 'all' | 'receipt' | 'shared';

/**
 * 기록 탭 "사진 모아보기" (ADR-0012, 2026-12-23 사용자 요청으로 새 모습): 처음엔 여행 → 일차 → 일정별로 묶어 보고,
 * [선택]·꾹 누르기로 여러 장 골라 일정 바꾸기·멤버와 공유·영수증으로·지우기. 멤버가 공유한 사진도 이름과 함께(ADR-0016).
 * 음식·풍경 등 분류([분류하기])는 누를 때만 보냄, 하루 60장
 */
export function PhotoAlbum() {
  const { t } = useTranslation();
  const loggedIn = useAuth((s) => s.status === 'user');
  const all = useLiveQuery(() => photoRepo.listAll(), []);
  const trips = useTrips();
  // 공유 사진은 여행 끝나고 30일까지만 서버에 있다 — 그 안의 여행만 묻는다
  const liveTrips = useMemo(
    () =>
      (trips ?? [])
        .filter((tr) => tr.endDate >= addDays(todayIn(tr.timezone), -31))
        .map((tr) => tr.id),
    [trips],
  );
  const remote = useRemotePhotos(liveTrips);
  const remoteList = useMemo(() => [...remote.values()].flatMap((v) => v.photos), [remote]);
  const entries = useMemo(() => mergeEntries(all ?? [], remoteList), [all, remoteList]);
  const tripKey = [...new Set(entries.map(entryOf.tripId))].sort().join(',');
  const tripIds = useMemo(() => (tripKey ? tripKey.split(',') : []), [tripKey]);
  const items = useLiveQuery(async () => itemRepo.listByTrips(tripIds), [tripIds]);
  const itemMap = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const currencies = useMemo(
    () =>
      new Map(
        (trips ?? []).flatMap((tr) => {
          const cc = tr.destinations.find((d) => d.countryCode)?.countryCode;
          return cc ? [[tr.id, COUNTRY_CURRENCY[cc]] as const] : [];
        }),
      ),
    [trips],
  );
  const [filter, setFilter] = useState<Filter>('trips');
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [moving, setMoving] = useState(false);
  const [saveTrip, setSaveTrip] = useState<string | null>(null);
  const urls = useMemo(
    // 축소판이 있으면 그것으로 (원본은 크게 볼 때만, docs/35 A2)
    () => new Map((all ?? []).map((p) => [p.id, URL.createObjectURL(p.thumb ?? p.blob)])),
    [all],
  );
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  // 축소판이 없는 예전 사진은 한가할 때 만들어 둔다
  useEffect(() => {
    let alive = true;
    void photoRepo.fillThumbs(all ?? [], () => alive).catch(() => {});
    return () => {
      alive = false;
    };
  }, [all]);
  if (!all || entries.length === 0) return null;

  const photos = all.filter((p) => p.kind === 'photo');
  const receipts = all.filter((p) => p.kind === 'receipt');
  const shared = entries.filter((e) => (e.kind === 'local' ? !!e.row.sharedAt : true));
  const todo = photos.filter((p) => !p.tag);
  const count = (k: PhotoTag) => photos.filter((p) => p.tag === k).length;
  const local = (rows: PhotoRow[]): PhotoEntry[] => rows.map((row) => ({ kind: 'local', row }));
  const flat: PhotoEntry[] =
    filter === 'all' || filter === 'trips'
      ? entries
      : filter === 'receipt'
        ? local(receipts)
        : filter === 'shared'
          ? shared
          : local(photos.filter((p) => p.tag === filter));
  // 기기에 없는 여행(지운 여행)의 사진도 보이게 — 이름 없는 묶음으로
  const known = (trips ?? []).filter((tr) => tripIds.includes(tr.id));
  const tripList = [
    ...known,
    ...tripIds
      .filter((id) => !known.some((tr) => tr.id === id))
      .map((id) => ({ id, title: t('album.unknownTrip'), startDate: '', endDate: '' })),
  ];
  const groups =
    filter === 'trips'
      ? groupPhotos<AlbumPhoto>(
          entries.map((e) => ({
            id: entryOf.id(e),
            tripId: entryOf.tripId(e),
            itemId: entryOf.itemId(e),
            createdAt: entryOf.createdAt(e),
            entry: e,
          })),
          tripList,
          itemMap,
          new Map(known.map((tr) => [tr.id, getTripDays(tr.startDate, tr.endDate)])),
        )
      : [];
  // 사진 창에서 넘길 순서 = 화면에 보이는 순서
  const shown: PhotoEntry[] =
    filter === 'trips'
      ? groups.flatMap((g) =>
          g.days.flatMap((d) => d.items.flatMap((i) => i.photos.map((p) => p.entry))),
        )
      : flat;
  const openIndex = openId ? shown.findIndex((e) => entryOf.id(e) === openId) : -1;
  const keepUntil = new Map(
    [...remote].flatMap(([id, v]) =>
      v.keepUntil && v.photos.length ? [[id, v.keepUntil] as const] : [],
    ),
  );
  const picked = all.filter((p) => selected.has(p.id));

  const classify = async () => {
    setBusy(true);
    try {
      for (const p of todo) {
        const r = await photoNames(p.blob, 'labels');
        if (r === 'limit') return toast(t('album.limit'));
        if (r === 'unavailable') return toast(t('album.failed'));
        await photoRepo.setTag(p.id, photoTag(r.names));
      }
      toast(t('album.done'));
    } catch {
      toast(t('album.failed'));
    } finally {
      setBusy(false);
    }
  };

  const endSelect = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  /** 고른 사진마다 하고 마지막에 한 번 알림 */
  const each = async (fn: (p: PhotoRow) => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      let failed = 0;
      for (const p of picked) {
        // 한 장이 실패해도 나머지는 계속하고, 실패한 수를 알린다
        const r = await fn(p).catch(() => 'failed');
        if (r !== undefined && r !== 'ok') failed++;
      }
      forgetRemotePhotos();
      toast(failed ? t('photoShare.partFailed', { n: failed }) : done);
      endSelect();
    } finally {
      setBusy(false);
    }
  };
  const allShared =
    picked.length > 0 && picked.filter((p) => p.kind === 'photo').every((p) => !!p.sharedAt);
  const allReceipts = picked.length > 0 && picked.every((p) => p.kind === 'receipt');
  const moveTrip = (() => {
    const ids = new Set(picked.map((p) => p.tripId));
    return ids.size === 1 ? (trips ?? []).find((tr) => ids.has(tr.id)) : undefined;
  })();

  const chip = (value: Filter, label: string) => (
    <Chip
      key={value}
      role="radio"
      aria-checked={filter === value}
      selected={filter === value}
      onClick={() => setFilter(value)}
    >
      {label}
    </Chip>
  );

  const saveFor = saveTrip ? (trips ?? []).find((tr) => tr.id === saveTrip) : undefined;

  return (
    <section
      aria-label={t('album.title')}
      className={`flex flex-col gap-3 ${selecting ? 'pb-28' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-body-1 font-semibold">
          {selecting ? t('photoShare.picked', { n: selected.size }) : t('album.title')}
        </h2>
        <button
          type="button"
          onClick={() => (selecting ? endSelect() : setSelecting(true))}
          className={`h-9 shrink-0 rounded-full px-3.5 text-body-2 font-medium ${
            selecting ? 'bg-fg text-bg' : 'border border-line text-fg-sub'
          }`}
        >
          {selecting ? t('photoShare.done') : t('photoShare.select')}
        </button>
      </div>
      {!selecting && (
        <ScrollRow role="radiogroup" aria-label={t('album.title')} className="flex gap-2">
          {chip('trips', t('album.byTrip'))}
          {chip('all', t('album.all', { n: entries.length }))}
          {receipts.length > 0 && chip('receipt', t('album.receipts', { n: receipts.length }))}
          {loggedIn && shared.length > 0 && chip('shared', t('album.shared', { n: shared.length }))}
          {PHOTO_TAGS.filter((k) => count(k) > 0).map((k) =>
            chip(k, t(`album.tag.${k}`, { n: count(k) })),
          )}
        </ScrollRow>
      )}
      {filter === 'trips' ? (
        <PhotoAlbumTrips
          groups={groups}
          thumbs={urls}
          keepUntil={keepUntil}
          selecting={selecting}
          selected={selected}
          onOpen={(id) => (selecting ? toggle(id) : setOpenId(id))}
          onHold={(id) => {
            setSelecting(true);
            setSelected(new Set([id]));
          }}
          onPickMany={(ids) => setSelected((s) => new Set([...s, ...ids]))}
          onSaveAll={setSaveTrip}
        />
      ) : (
        <ul className="grid grid-cols-4 gap-1.5">
          {flat.map((e, i) => {
            const id = entryOf.id(e);
            return (
              <li key={id}>
                <PhotoThumb
                  entry={e}
                  thumb={urls.get(id)}
                  label={t('photos.openN', {
                    kind: t(
                      e.kind === 'local' && e.row.kind === 'receipt'
                        ? 'photos.receipt'
                        : 'photos.photo',
                    ),
                    n: i + 1,
                  })}
                  orphan={items !== undefined && !itemMap.has(entryOf.itemId(e))}
                  selecting={selecting}
                  selected={selected.has(id)}
                  onOpen={() => (selecting ? toggle(id) : setOpenId(id))}
                  onHold={() => {
                    setSelecting(true);
                    setSelected(new Set([id]));
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      {!selecting && todo.length > 0 && (
        <div className="flex flex-col gap-1">
          <Button
            variant="secondary"
            fullWidth
            loading={busy}
            leading={<Tags aria-hidden="true" className="size-4" />}
            onClick={() => void classify()}
          >
            {t('album.classify', { n: todo.length })}
          </Button>
          <p className="text-micro text-fg-muted">{t('album.note')}</p>
        </div>
      )}
      {selecting && (
        <PhotoSelectBar
          count={picked.length}
          allShared={allShared}
          allReceipts={allReceipts}
          canShare={loggedIn && picked.some((p) => p.kind === 'photo')}
          busy={busy}
          onMove={() => (moveTrip ? setMoving(true) : toast(t('photoShare.oneTrip')))}
          onShare={() =>
            void each(
              (p) =>
                p.kind !== 'photo'
                  ? Promise.resolve(undefined)
                  : allShared
                    ? unsharePhoto(p)
                    : p.sharedAt
                      ? Promise.resolve(undefined)
                      : sharePhoto(p),
              t(allShared ? 'photoShare.off' : 'photoShare.on'),
            )
          }
          onKind={() =>
            void each(
              (p) => setPhotoKind(p, allReceipts ? 'photo' : 'receipt'),
              t('photoShare.kindDone'),
            )
          }
          onDelete={() =>
            void confirmDelete(t('photoShare.deleteN', { n: picked.length })).then(
              (ok) => ok && void each((p) => removePhoto(p), t('photoShare.deleted')),
            )
          }
        />
      )}
      {moving && moveTrip && (
        <Suspense fallback={null}>
          <AttachPickSheet
            trip={moveTrip}
            today={todayIn(moveTrip.timezone)}
            guessId={picked[0]?.itemId ?? null}
            label={t('photoShare.changeN', { n: picked.length })}
            onPick={(id, title) => {
              setMoving(false);
              void each(
                (p) => movePhoto(p, id),
                t('photos.attachedN', { title, n: picked.length }),
              );
            }}
            onClose={() => setMoving(false)}
          />
        </Suspense>
      )}
      {openIndex >= 0 && (
        <PhotoViewer
          entries={shown}
          index={openIndex}
          onIndex={(i) => setOpenId(entryOf.id(shown[i]!))}
          currencyOf={(id) => currencies.get(id)}
          onClose={() => setOpenId(null)}
        />
      )}
      {saveFor && (
        <Suspense fallback={null}>
          <TripPhotosSaveSheet
            tripId={saveFor.id}
            title={saveFor.title}
            remote={remote.get(saveFor.id)?.photos ?? []}
            onClose={() => setSaveTrip(null)}
          />
        </Suspense>
      )}
    </section>
  );
}
