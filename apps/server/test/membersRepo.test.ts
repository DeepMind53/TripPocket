import { openDb } from '../src/db/database';
import { tripRoleOf } from '../src/repositories/membersRepo';

describe('tripRoleOf (2026-12-16 M1)', () => {
  it('멤버면 역할, 아니면 null', () => {
    const db = openDb(':memory:');
    db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u', 'n', 'x')").run();
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', 'u', 'editor', 'x')",
    ).run();
    expect(tripRoleOf(db, 't', 'u')).toBe('editor');
    expect(tripRoleOf(db, 't', 'other')).toBeNull();
    expect(tripRoleOf(db, 'other', 'u')).toBeNull();
    db.close();
  });
});
