import { useTranslation } from '../../../i18n';

/** 실험실 2차 [샘플]: 근처 관광공사 추천 (경복궁 근처) */
export function TourNearSample() {
  const { t } = useTranslation();
  const rows = [
    {
      kind: 'spot' as const,
      list: [
        ['국립민속박물관', 251],
        ['경복궁 건청궁', 363],
      ] as const,
    },
    { kind: 'food' as const, list: [['토속촌 삼계탕', 520]] as const },
    { kind: 'culture' as const, list: [['국립현대미술관 서울', 308]] as const },
  ];
  return (
    <div className="flex flex-col gap-2 rounded-btn bg-bg-subtle px-3 py-2 text-caption">
      <span className="text-caption text-fg-muted">{t('labNear.sampleKto')}</span>
      {rows.map((g) => (
        <div key={g.kind} className="flex flex-col gap-0.5">
          <span className="font-semibold text-fg">{t(`labNear.kind.${g.kind}`)}</span>
          {g.list.map(([name, m]) => (
            <span key={name} className="text-body-2 text-fg">
              {name}
              <span className="tabular ml-1.5 text-caption text-fg-muted">
                {t('labNear.meters', { m })}
              </span>
            </span>
          ))}
        </div>
      ))}
      <span className="text-micro text-fg-muted">{t('labNear.sourceKto')}</span>
    </div>
  );
}

/** 실험실 2차 [샘플]: 근처 명소 (위키백과, 에펠탑 근처) */
export function WikiNearSample() {
  const { t } = useTranslation();
  const list = [
    ['이에나교', 279],
    ['트로카데로 정원', 544],
    ['비르아켐 다리', 594],
  ] as const;
  return (
    <div className="flex flex-col gap-1 rounded-btn bg-bg-subtle px-3 py-2 text-caption">
      <span className="text-caption text-fg-muted">{t('labNear.sampleWiki')}</span>
      {list.map(([name, m]) => (
        <span key={name} className="text-body-2 text-fg">
          {name}
          <span className="tabular ml-1.5 text-caption text-fg-muted">
            {t('labNear.meters', { m })}
          </span>
        </span>
      ))}
      <span className="text-micro text-fg-muted">{t('labNear.sourceWiki')}</span>
    </div>
  );
}
