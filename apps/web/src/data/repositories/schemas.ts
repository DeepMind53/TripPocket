import type * as SchemaSetModule from './schemaSet';

type SchemaSet = typeof SchemaSetModule;

let loading: Promise<SchemaSet> | undefined;

/**
 * 저장 전 검사 스키마(zod)를 처음 저장할 때 불러온다 — 첫 화면은 읽기만 하므로 zod(약 10KB)를 싣지 않는다 (2026-12-11).
 * Dexie 트랜잭션 안에서 기다리면 트랜잭션이 끝나 버리므로, 트랜잭션을 열기 전에 부른다
 */
export function loadSchemas(): Promise<SchemaSet> {
  loading ??= import('./schemaSet');
  return loading;
}
