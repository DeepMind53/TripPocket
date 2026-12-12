import { ShieldPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLab } from '../../data/labsStore';
import { getQuarantine } from '../../data/services/quarantineInfo';
import { useTranslation } from '../../i18n';
import { InlineIcon } from '../../shared/ui/InlineIcon';
import { countryName } from '../common/countryName';

/** 질병관리청 공식 누리집 (검역 정보 원문은 여기서) */
const KDCA_URL = 'https://www.kdca.go.kr';

/**
 * 검역감염병 지정 나라 (실험실, 2026-12-12): 여행 나라(한국 빼고)마다 질병관리청이 지금 지정한 검역감염병.
 * 기관 값과 출처만 보여 준다 (자체 판단·건강 조언 없음). 외교부 안전공지 바로 아래
 */
export function QuarantineNotice({ countries }: { countries: readonly string[] }) {
  const on = useLab('quarantineRegion');
  const key = [...new Set(countries.filter((c) => c !== 'KR'))].sort().join(',');
  if (!on || !key) return null;
  return <List key={key} codes={key} />;
}

function List({ codes }: { codes: string }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<{ cc: string; names: string[] }[] | null>(null);
  useEffect(() => {
    let alive = true;
    const list = codes.split(',');
    void Promise.all(list.map((cc) => getQuarantine(cc))).then((all) => {
      if (!alive) return;
      setRows(
        all
          .map((d, i) => ({ cc: list[i]!, names: d.map((x) => x.name) }))
          .filter((r) => r.names.length > 0),
      );
    });
    return () => {
      alive = false;
    };
  }, [codes]);
  if (!rows?.length) return null;
  return (
    <section aria-label={t('quarantine.title')} className="flex flex-col gap-1.5">
      <h3 className="text-caption font-medium text-fg-muted">
        <InlineIcon icon={ShieldPlus} />
        {t('quarantine.title')}
      </h3>
      <ul className="flex flex-col gap-1">
        {rows.map((r) => (
          <li key={r.cc} className="rounded-btn bg-bg-subtle px-3 py-2 text-caption">
            <span className="font-semibold text-fg">{countryName(r.cc)}</span>
            <span className="break-keep text-fg-sub"> {r.names.join(', ')}</span>
          </li>
        ))}
      </ul>
      <a
        href={KDCA_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-micro text-fg-muted underline"
      >
        {t('quarantine.source')}
      </a>
    </section>
  );
}
