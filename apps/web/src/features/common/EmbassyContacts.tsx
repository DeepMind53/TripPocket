import type { LatLng, MissionsInfo } from '@trippocket/shared';
import { Landmark, PhoneCall } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getMissions } from '../../data/services/travelInfo';
import { sortMissionsByNear } from '../../domain/missions';
import { useTranslation } from '../../i18n';
import { InlineIcon } from '../../shared/ui/InlineIcon';
import { MissionCard } from './MissionCard';

/** 처음엔 가까운 3곳만 (일본·미국은 10곳이 넘는다) */
const FIRST = 3;

/**
 * 실험실 "재외공관 연락처" (docs/34 §4.4 K6): 긴급 연락처 시트의 나라 칸 아래에 한국 대사관·총영사관.
 * 외교부 재외공관 정보를 서버로 한 번 받아 기기에 30일 저장 → 오프라인에서도 보인다. 못 받으면 아무것도 안 보임.
 * + 현지 연락처(경찰·구급·병원, 외교부 글): 접어 두고 누르면 펼친다. 서버가 HTML을 글자로만 바꿔 보낸다 (HTML로 넣지 않음)
 */
export function EmbassyContacts({
  country,
  near,
}: {
  country: string;
  /** 여행지 도시 좌표 (가까운 공관 먼저) */
  near: readonly LatLng[];
}) {
  const { t } = useTranslation();
  const [list, setList] = useState<(MissionsInfo & { cc: string }) | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let alive = true;
    void getMissions(country).then((info) => {
      if (alive && info) setList({ ...info, cc: country });
    });
    return () => {
      alive = false;
    };
  }, [country]);
  const nearKey = near.map((p) => `${p.lat},${p.lng}`).join('|');
  const sorted = useMemo(
    () => (list && list.cc === country ? sortMissionsByNear(list.missions, near) : []),
    // near는 렌더마다 새 배열이라 좌표 글자로 비교
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, country, nearKey],
  );
  const contacts = list && list.cc === country ? list.contacts : '';
  if (sorted.length === 0 && !contacts) return null;
  const shown = all ? sorted : sorted.slice(0, FIRST);
  return (
    <div className="flex flex-col gap-1.5">
      <h4 className="text-caption font-medium text-fg-muted">
        <InlineIcon icon={Landmark} />
        {t('emergency.missionsTitle')}
      </h4>
      {sorted.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {shown.map((m) => (
            <MissionCard key={`${m.name}|${m.tel}`} mission={m} />
          ))}
        </ul>
      )}
      {!all && sorted.length > FIRST && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="min-h-11 self-start text-caption font-medium text-primary"
        >
          {t('emergency.missionsMore', { n: sorted.length - FIRST })}
        </button>
      )}
      {contacts && (
        <details className="rounded-card bg-bg-subtle px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-caption font-medium text-fg">
            <InlineIcon icon={PhoneCall} />
            {t('emergency.localContacts')}
          </summary>
          <p className="pb-2.5 text-caption break-words whitespace-pre-line text-fg-sub">
            {contacts}
          </p>
        </details>
      )}
      <p className="text-micro whitespace-pre-line text-fg-muted">{t('emergency.missionsFrom')}</p>
    </div>
  );
}
