import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { useAuth } from '../../data/authStore';
import { LegalPage } from './LegalPage';

const me = { id: 'u1', nickname: '나', createdAt: '2026-10-23', providers: ['kakao'] };

function open(doc: string) {
  render(
    <MemoryRouter initialEntries={[`/legal/${doc}`]}>
      <Routes>
        <Route path="/legal/:doc" element={<LegalPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => useAuth.setState({ status: 'anon', me: null }));

describe('오픈소스·데이터 출처는 관리자에게만 (2026-12-12)', () => {
  it('일반 사용자·로그인 안 한 사람은 도움말로', () => {
    useAuth.setState({ status: 'user', me: { ...me, isAdmin: false } });
    open('licenses');
    expect(screen.queryByText('데이터·글꼴 출처')).toBeNull();
    expect(screen.getByRole('heading', { name: '도움말' })).toBeInTheDocument();
  });

  it('관리자는 출처 목록을 본다', () => {
    useAuth.setState({ status: 'user', me: { ...me, isAdmin: true } });
    open('licenses');
    expect(screen.getByText('데이터·글꼴 출처')).toBeInTheDocument();
  });
});
