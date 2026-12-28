import { REVIEW_PHOTOS_MAX } from '@trippocket/shared';
import { ImagePlus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from '../../i18n';
import { toast } from '../../shared/ui';
import { toDraft, type DraftPhoto } from './reviewPhotoDraft';

/** 후기 사진 붙이기 (2026-12-28 사용자 요청, ADR-0017): 5장까지, 기기에서 줄이고 위치 정보를 지운다 */
export function ReviewPhotoField({
  photos,
  onChange,
}: {
  photos: readonly DraftPhoto[];
  onChange: (update: (cur: readonly DraftPhoto[]) => DraftPhoto[]) => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const offline = navigator.onLine === false;

  async function add(files: File[]) {
    setBusy(true);
    let bad = 0;
    for (const f of files.slice(0, REVIEW_PHOTOS_MAX - photos.length)) {
      const d = await toDraft(f);
      if (d) onChange((cur) => [...cur, d]);
      else bad++;
    }
    setBusy(false);
    if (bad) toast(t('review.photoBad'));
  }

  return (
    <section aria-label={t('review.photos')} className="flex flex-col gap-1.5">
      <span className="text-body-2 font-medium">{t('review.photos')}</span>
      <div className="flex flex-wrap gap-2">
        {photos.map((p, i) => (
          <span key={p.id} className="relative size-16">
            <img src={p.url} alt="" className="size-16 rounded-btn bg-bg-subtle object-cover" />
            <button
              type="button"
              aria-label={t('review.photoRemove', { n: i + 1 })}
              onClick={() => onChange((cur) => cur.filter((x) => x.id !== p.id))}
              className="absolute -top-2 -right-2 grid size-8 place-items-center"
            >
              <span className="grid size-5 place-items-center rounded-full bg-fg text-bg">
                <X aria-hidden="true" className="size-3" />
              </span>
            </button>
          </span>
        ))}
        {photos.length < REVIEW_PHOTOS_MAX && (
          <button
            type="button"
            aria-label={t('review.photoAdd')}
            disabled={busy || offline}
            onClick={() => input.current?.click()}
            className="grid size-16 place-items-center rounded-btn border border-dashed border-line text-fg-sub active:bg-bg-subtle disabled:opacity-50"
          >
            <ImagePlus aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>
      <p className="text-micro whitespace-pre-line text-fg-muted">
        {offline ? t('review.photoOffline') : t('review.photoHint', { n: REVIEW_PHOTOS_MAX })}
      </p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void add(files);
        }}
      />
    </section>
  );
}
