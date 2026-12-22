import { PackageCheck, TriangleAlert } from 'lucide-react';
import { CUSTOMS_CHECKED_AT, type CustomsRegion } from '../../data/customs.data';
import { useTranslation } from '../../i18n';

/**
 * 실험실 "면세·검역 주의" (customsCheck, 2026-12-22): 한 나라·지역의 면세 한도와 자주 걸리는 것.
 * 앱에 넣은 표라 기준일·공식 링크를 함께 (data/customs.data.ts, 월간 갱신 A6)
 */
export function CustomsCard({ region, entry }: { region: CustomsRegion; entry: boolean }) {
  const { t } = useTranslation();
  const title = entry ? t('customs.entry', { name: region.name }) : t('customs.return');
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-1.5 rounded-card border border-line bg-surface px-3 py-2.5"
    >
      <h3 className="flex items-center gap-1.5 text-body-2 font-semibold">
        <PackageCheck aria-hidden="true" className="size-4 text-primary" />
        {title}
      </h3>
      <ul className="flex flex-col gap-0.5 text-caption text-fg-sub">
        {region.limits.map((l) => (
          <li key={l}>· {l}</li>
        ))}
      </ul>
      <ul
        aria-label={t('customs.watch')}
        className="flex flex-col gap-0.5 rounded-btn bg-warning/10 px-2 py-1.5 text-caption text-fg"
      >
        {region.watch.map((w) => (
          <li key={w} className="flex items-start gap-1.5">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warning" />
            {w}
          </li>
        ))}
      </ul>
      <p className="text-micro text-fg-muted">
        {t('customs.source', { date: CUSTOMS_CHECKED_AT.replaceAll('-', '.') })}{' '}
        <a href={region.url} target="_blank" rel="noreferrer" className="text-primary underline">
          {t('customs.link')}
        </a>
      </p>
    </section>
  );
}
