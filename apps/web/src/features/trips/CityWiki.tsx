import { InlineIcon } from '../../shared/ui/InlineIcon';
import { BookOpen, ChevronDown, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../data/api/client';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { useTranslation } from '../../i18n';

export interface CitySummary {
  title: string;
  extract: string;
  url: string;
}

const TTL = 30 * 86_400_000;

/** 서버(위키백과 요약, 서버도 30일 저장) → 기기에 30일 저장. 보내는 것은 도시 이름뿐. 없는 문서면 null */
async function loadSummary(name: string): Promise<CitySummary | null> {
  const key = `cityIntro:${name}`;
  const hit = await settingsRepo.get<{ at: number; value: CitySummary | null } | null>(key, null);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const res = await api<{ summary: CitySummary | null }>(
    `/api/info/summary?title=${encodeURIComponent(name)}`,
  );
  if (!res.ok) return hit?.value ?? null;
  await settingsRepo.set(key, { at: Date.now(), value: res.data.summary });
  return res.data.summary;
}

/**
 * 실험실 "도시 소개" cityWiki (2026-12-15 사용자 요청): 새 여행 만들기에서 고른 도시의 위키백과 두 문장.
 * 처음엔 접어 두고, 펼치면 출처(CC BY-SA)와 원문 링크. 문서가 없거나 서버가 안 되면 아무것도 안 보인다
 */
export function CityWiki({ name }: { name: string }) {
  const [summary, setSummary] = useState<CitySummary | null>(null);
  useEffect(() => {
    let alive = true;
    void loadSummary(name)
      .then((s) => alive && setSummary(s))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [name]);
  return summary ? <CityWikiBox summary={summary} /> : null;
}

export function CityWikiBox({
  summary,
  defaultOpen = false,
}: {
  summary: CitySummary;
  defaultOpen?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="flex flex-col rounded-btn bg-bg-subtle px-3 py-1 text-caption text-fg-sub">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-10 items-center gap-1.5 text-left font-semibold text-fg"
      >
        <span className="flex-1">
          <InlineIcon icon={BookOpen} />
          {t('cityIntro.title', { name: summary.title })}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="flex flex-col gap-1 pb-2">
          <p>{summary.extract}</p>
          <a
            href={summary.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-10 items-center gap-1 text-micro text-fg-muted"
          >
            {t('cityIntro.source')} · {t('cityIntro.open')}
            <ExternalLink aria-hidden="true" className="size-3" />
          </a>
        </div>
      )}
    </div>
  );
}
