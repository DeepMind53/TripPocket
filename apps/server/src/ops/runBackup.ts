import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { backupName, decryptBackup, encryptBackup, pruneList } from './backup';

/**
 * 야간 백업: SQLite 온라인 백업(VACUUM INTO) → 압축·암호화 → 각 폴더에 저장 → 오래된 것 정리.
 * 한 폴더(예: 외장 디스크 빠짐)가 실패해도 다른 폴더에는 저장. 돌려줌: 저장한 파일 경로들
 */
export function runBackup(opts: { dataDir: string; key: string; dirs: string[]; now?: Date }): {
  saved: string[];
  failed: string[];
} {
  if (opts.key.length < 16) throw new Error('BACKUP_KEY(16자 이상)가 필요해요');
  if (opts.dirs.length === 0) throw new Error('BACKUP_DIRS가 필요해요');
  const now = opts.now ?? new Date();
  const snapshot = join(tmpdir(), `trippocket-snapshot-${process.pid}-${now.getTime()}.sqlite`);
  rmSync(snapshot, { force: true });
  let encrypted: Buffer;
  try {
    const db = new DatabaseSync(join(opts.dataDir, 'trippocket.sqlite'), { readOnly: true });
    try {
      // 서버가 켜져 있어도 일관된 사본 (WAL 포함)
      db.prepare('VACUUM INTO ?').run(snapshot);
    } finally {
      db.close();
    }
    encrypted = encryptBackup(readFileSync(snapshot), opts.key);
  } finally {
    // 암호화하지 않은 사본은 실패해도 임시 폴더에 남기지 않는다
    rmSync(snapshot, { force: true });
  }

  const name = backupName(now);
  const saved: string[] = [];
  const failed: string[] = [];
  for (const dir of opts.dirs) {
    const tmp = join(dir, `${name}.part`);
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(tmp, encrypted);
      renameSync(tmp, join(dir, name)); // 다 쓴 뒤에만 이름을 바꿔 반쪽 파일이 남지 않게
      for (const old of pruneList(readdirSync(dir), now)) unlinkSync(join(dir, old));
      saved.push(join(dir, name));
    } catch {
      // 반쪽 파일(.part)은 정리 목록(pruneList)에 잡히지 않으니 여기서 지운다
      try {
        rmSync(tmp, { force: true });
      } catch {
        // 폴더 자체를 못 쓰는 경우 (외장 디스크 빠짐 등)
      }
      failed.push(dir);
    }
  }
  return { saved, failed };
}

/**
 * 복구: 새 경로에 풀고 무결성 확인 (기존 DB는 덮어쓰지 않음).
 * 순번(rev)은 크게 올려 둔다 — 백업 뒤까지 받은 기기는 그 순번 다음부터 받으므로,
 * 백업 때 순번에서 이어 가면 복구 뒤에 생긴 변경을 영영 받지 못한다
 * 돌려줌: 사용자 수·기록 수 (리허설 확인용)
 */
export function runRestore(
  file: string,
  target: string,
  key: string,
  now = new Date(),
): { users: number; records: number } {
  if (existsSync(target)) throw new Error(`이미 있는 파일이에요: ${target} (덮어쓰지 않음)`);
  // 암호부터 확인한 뒤 폴더를 만든다 (복구 리허설 폴더가 없어도 되게)
  const plain = decryptBackup(readFileSync(file), key);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, plain);
  const db = new DatabaseSync(target);
  try {
    const check = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    if (check.integrity_check !== 'ok')
      throw new Error(`무결성 검사 실패: ${check.integrity_check}`);
    db.prepare("UPDATE counters SET value = MAX(value + 1000000, ?) WHERE name = 'rev'").run(
      Math.floor(now.getTime() / 1000),
    );
    // 복구했다고 알린다 — 기기가 백업 뒤에 올렸던 기록을 비교해 다시 올리게 (web syncEngine)
    db.prepare("INSERT OR REPLACE INTO counters (name, value) VALUES ('restored_at', ?)").run(
      now.getTime(),
    );
    const count = (t: string) =>
      (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
    return { users: count('users'), records: count('records') };
  } finally {
    db.close();
  }
}
