import { api } from './client';

/** 받은 관리자 메시지 (서버 routes/messages.ts, 2026-12-12) */
export interface InboxMessage {
  id: string;
  body: string;
  createdAt: string;
}

const enc = encodeURIComponent;

export const messagesApi = {
  /** 아직 확인하지 않은 것 (오래된 것 먼저) */
  unread: () => api<{ messages: InboxMessage[] }>('/api/me/messages'),
  read: (id: string) => api(`/api/me/messages/${enc(id)}/read`, { method: 'POST' }),
  /** 답장은 메시지마다 한 번 (확인도 함께) */
  reply: (id: string, body: string) =>
    api(`/api/me/messages/${enc(id)}/reply`, { method: 'POST', body: JSON.stringify({ body }) }),
};
