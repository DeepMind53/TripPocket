import type { NavigateFunction } from 'react-router';
import { t } from '../../i18n';
import { showNotice, toast } from '../../shared/ui';

/**
 * 샘플 여행 만들기 (홈 "샘플 여행으로 둘러보기"·실험실 "샘플 테스트" 같은 샘플, 2026-12-21).
 * 오사카 여행으로 옮긴 뒤 1시간 뒤 자동 삭제를 알린다. 샘플 코드는 누를 때만 불러온다
 */
export function startSample(navigate: NavigateFunction): Promise<void> {
  return (
    import('../../data/labSample')
      .then(async (m) => {
        const id = await m.createLabSample();
        void navigate(`/trips/${id}/plan`);
        void showNotice({
          title: t('labs.sample.noticeTitle'),
          message: t('labs.sample.notice', { n: m.SAMPLE_TRIPS }),
          ok: t('labs.sample.noticeOk'),
        });
      })
      // 오프라인에서 코드를 못 받았거나 저장에 실패하면 알린다
      .catch(() => {
        toast(t('common.failed'));
      })
  );
}
