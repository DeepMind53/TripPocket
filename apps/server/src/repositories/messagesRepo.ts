import { uuidv7 } from '@trippocket/shared';
import type { Db } from '../db/database';

/** 관리자 메시지 보관 기간 (사용자 결정 2026-12-12) */
export const MESSAGE_KEEP_DAYS = 90;
/** 메시지·답장 글자 수 */
export const MESSAGE_MAX = 500;

export interface AdminMessage {
  id: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  reply: string | null;
  repliedAt: string | null;
}

interface Row {
  id: string;
  body: string;
  created_at: string;
  read_at: string | null;
  reply: string | null;
  replied_at: string | null;
}
const toMessage = (r: Row): AdminMessage => ({
  id: r.id,
  body: r.body,
  createdAt: r.created_at,
  readAt: r.read_at,
  reply: r.reply,
  repliedAt: r.replied_at,
});
const COLS = 'id, body, created_at, read_at, reply, replied_at';

/** 관리자 → 사용자 메시지 (사용자 관리에서 보내고, 받은 사람은 앱을 열 때 창으로 본다) */
export function messagesRepo(db: Db) {
  let prunedOn = '';
  function prune(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (prunedOn === today) return;
    prunedOn = today;
    const cut = new Date(Date.now() - MESSAGE_KEEP_DAYS * 86_400_000).toISOString();
    db.prepare('DELETE FROM admin_messages WHERE created_at < ?').run(cut);
  }

  return {
    prune,
    userExists: (userId: string): boolean =>
      !!db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId),
    send(userId: string, body: string): AdminMessage {
      prune();
      const m: AdminMessage = {
        id: uuidv7(),
        body,
        createdAt: new Date().toISOString(),
        readAt: null,
        reply: null,
        repliedAt: null,
      };
      db.prepare(
        'INSERT INTO admin_messages (id, user_id, body, created_at) VALUES (?, ?, ?, ?)',
      ).run(m.id, userId, m.body, m.createdAt);
      return m;
    },
    /** 관리자 화면: 그 사람에게 보낸 것 전부 (최근 것 먼저) */
    listFor(userId: string): AdminMessage[] {
      prune();
      return (
        db
          .prepare(`SELECT ${COLS} FROM admin_messages WHERE user_id = ? ORDER BY created_at DESC`)
          .all(userId) as unknown as Row[]
      ).map(toMessage);
    },
    /** 받은 사람: 아직 확인하지 않은 것 (오래된 것 먼저) */
    unread(userId: string): AdminMessage[] {
      return (
        db
          .prepare(
            `SELECT ${COLS} FROM admin_messages WHERE user_id = ? AND read_at IS NULL ORDER BY created_at`,
          )
          .all(userId) as unknown as Row[]
      ).map(toMessage);
    },
    unreadCount(userId: string): number {
      return (
        db
          .prepare('SELECT COUNT(*) AS n FROM admin_messages WHERE user_id = ? AND read_at IS NULL')
          .get(userId) as { n: number }
      ).n;
    },
    /** 확인 — 내 메시지만. 없으면 false */
    markRead(userId: string, id: string): boolean {
      const res = db
        .prepare(
          'UPDATE admin_messages SET read_at = COALESCE(read_at, ?) WHERE id = ? AND user_id = ?',
        )
        .run(new Date().toISOString(), id, userId);
      return Number(res.changes) > 0;
    },
    /** 답장 한 번 (확인도 함께). 'not_found' | 'already' | 'ok' */
    reply(userId: string, id: string, text: string): 'ok' | 'not_found' | 'already' {
      const row = db
        .prepare('SELECT reply FROM admin_messages WHERE id = ? AND user_id = ?')
        .get(id, userId) as { reply: string | null } | undefined;
      if (!row) return 'not_found';
      if (row.reply !== null) return 'already';
      const now = new Date().toISOString();
      db.prepare(
        'UPDATE admin_messages SET reply = ?, replied_at = ?, read_at = COALESCE(read_at, ?) WHERE id = ? AND reply IS NULL',
      ).run(text, now, now, id);
      return 'ok';
    },
  };
}
