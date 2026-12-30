import { Languages } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../data/api/client';
import { medsChunks, updateTravelProfile, useTravelProfile } from '../../data/travelProfile';
import { useTranslation } from '../../i18n';
import { Button, toast } from '../../shared/ui';

/**
 * 직접 추가한 음식·복용약을 건강 카드용으로 번역 (사용자 결정 2026-11-02: 무료 AI로 먼저, 안 되면 번역기 바로가기).
 * 누를 때만 이름을 서버 → 무료 AI로 보내고, 받은 번역은 이 기기에만 남긴다
 */
export function TranslateCardsButton() {
  const { t } = useTranslation();
  const p = useTravelProfile();
  const [busy, setBusy] = useState(false);
  const foods = p.customFoods;
  const meds = p.meds.trim();
  const missing =
    foods.filter((c) => !c.tr).length + (meds && !Object.keys(p.medsTr).length ? 1 : 0);
  if (foods.length === 0 && !meds) return null;

  async function run() {
    setBusy(true);
    const parts = medsChunks(meds);
    const terms = [
      ...foods.map((c, i) => ({ id: `f${i}`, ko: c.ko, en: c.en })),
      // 약은 길면 나눠 보낸다 — 앞부분만 번역하면 건강 카드에서 약이 빠진다 (2026-12-30)
      ...parts.map((ko, i) => ({ id: `m${i}`, ko, en: '' })),
    ];
    const res = await api<{ translations: Record<string, Record<string, string>> }>(
      '/api/translate/terms',
      { method: 'POST', body: JSON.stringify({ terms }) },
    );
    setBusy(false);
    if (!res.ok) {
      toast(t('profile.translateFailed'));
      return;
    }
    const tr = res.data.translations;
    // 번역을 기다리는 동안 목록·약을 고쳤을 수 있다 — 지금 값에서, 보낸 것과 같은 음식·약에만 붙인다
    // (보낼 때의 목록으로 덮으면 그사이 더한 음식이 사라졌다)
    const sent = new Map(
      foods.map((c, i) => [
        `${c.ko}
${c.en}`,
        tr[`f${i}`],
      ]),
    );
    // 모든 토막이 번역된 언어만 — 일부만 있으면 약이 빠진 카드가 된다
    const pieces = parts.map((_, i) => tr[`m${i}`] ?? {});
    const medsTr = Object.fromEntries(
      Object.keys(pieces[0] ?? {})
        .filter((lang) => pieces.every((p) => p[lang]))
        .map((lang) => [lang, pieces.map((p) => p[lang]).join('\n')]),
    );
    const now = useTravelProfile.getState();
    updateTravelProfile({
      customFoods: now.customFoods.map((c) => {
        const got = sent.get(`${c.ko}
${c.en}`);
        return got ? { ...c, tr: got } : c;
      }),
      ...(Object.keys(medsTr).length && now.meds.trim() === meds ? { medsTr } : {}),
    });
    toast(t('profile.translated'));
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-card bg-bg-subtle p-3">
      <Button variant="secondary" loading={busy} onClick={() => void run()}>
        <Languages aria-hidden="true" className="size-4" />
        {missing > 0 ? t('profile.translateN', { n: missing }) : t('profile.translateAgain')}
      </Button>
      <p className="text-micro whitespace-pre-line text-fg-muted">{t('profile.translateNote')}</p>
    </div>
  );
}
