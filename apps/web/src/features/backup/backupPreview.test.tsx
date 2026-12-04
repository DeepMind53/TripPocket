import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { tripRepo } from '../../data/repositories/tripRepo';
import { createBackup } from '../../data/services/backupService';

beforeEach(resetLocalDb);

it('복원 전 미리보기: 파일의 여행 목록, 전체 바꾸기면 이 기기에만 있는 여행 경고 (docs/35 B12)', async () => {
  const base = { destinations: [], timezone: 'Asia/Seoul', cover: {} };
  await tripRepo.create({ ...base, title: '제주', startDate: '2026-11-15', endDate: '2026-11-17' });
  const file = await createBackup();
  // 백업을 만든 뒤 이 기기에서만 만든 여행
  await tripRepo.create({
    ...base,
    title: '오사카',
    startDate: '2026-12-20',
    endDate: '2026-12-22',
  });

  const user = userEvent.setup();
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/backup'] })} />);
  const input = await screen.findByLabelText('백업 파일에서 복원', { selector: 'input' });
  await user.upload(
    input,
    new File([JSON.stringify(file)], 'b.json', { type: 'application/json' }),
  );
  const sheet = await screen.findByRole('dialog', { name: '백업 파일 복원' });
  const list = within(sheet).getByRole('region', { name: '들어 있는 여행 1개' });
  expect(within(list).getByText('제주')).toBeInTheDocument();
  expect(within(sheet).queryByRole('alert')).not.toBeInTheDocument();
  await user.click(within(sheet).getByRole('radio', { name: /전체 바꾸기/ }));
  expect(within(sheet).getByRole('alert')).toHaveTextContent('이 기기에만 있는 여행 1개');
  expect(within(sheet).getByRole('alert')).toHaveTextContent('오사카');
});
