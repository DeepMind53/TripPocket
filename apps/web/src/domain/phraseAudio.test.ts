import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { PHRASE_IDS, PHRASE_LANGS } from '@trippocket/shared';
import { phraseAudioFile, phraseAudioUrl, spokenPhrase } from './phraseAudio';

const DIR = resolve(__dirname, '../../public/phrases');

describe('회화 음성 파일 (2026-11-26)', () => {
  it('파일 이름은 언어·문장마다 다르고 늘 같다', () => {
    expect(phraseAudioFile('ja', 'ありがとう')).toBe(phraseAudioFile('ja', 'ありがとう'));
    expect(phraseAudioFile('ja', 'ありがとう')).not.toBe(phraseAudioFile('ja', 'こんにちは'));
    expect(phraseAudioFile('zh-CN', '你好')).not.toBe(phraseAudioFile('zh-TW', '你好'));
    expect(phraseAudioUrl('zh-TW', '你好')).toMatch(/^\/phrases\/zh-tw-[0-9a-f]{8}\.mp3$/);
  });

  it('태국어 남/여 끝말은 여성 목소리에 맞춰 하나만 읽는다', () => {
    expect(spokenPhrase('th', 'ขอบคุณครับ/ค่ะ')).toBe('ขอบคุณค่ะ');
    expect(spokenPhrase('th', 'ราคาเท่าไหร่ครับ/คะ')).toBe('ราคาเท่าไหร่คะ');
    expect(spokenPhrase('ja', 'A/B')).toBe('A/B');
  });

  it('모든 언어·문장의 음성 파일이 있고, 쓰지 않는 파일은 없다 (문장을 고치면 scripts/gen-phrase-audio.mjs)', () => {
    const want = new Set<string>();
    for (const l of PHRASE_LANGS)
      for (const id of PHRASE_IDS) {
        const f = phraseAudioFile(l.code, l.phrases[id]);
        want.add(f);
        expect(existsSync(resolve(DIR, f)), `${l.code} ${id}`).toBe(true);
      }
    expect(readdirSync(DIR).filter((f) => f.endsWith('.mp3') && !want.has(f))).toEqual([]);
  });

  it('받기 목록(manifest.json)이 모든 문장 파일과 실제 크기를 담는다 (문장을 고치면 scripts/gen-phrase-audio.mjs)', () => {
    const m = JSON.parse(readFileSync(resolve(DIR, 'manifest.json'), 'utf8')) as {
      langs: Record<string, [string, number][]>;
    };
    for (const l of PHRASE_LANGS) {
      const files = new Map(m.langs[l.code] ?? []);
      for (const id of PHRASE_IDS) {
        const f = phraseAudioFile(l.code, l.phrases[id]);
        expect(files.get(f), `${l.code} ${id}`).toBe(statSync(resolve(DIR, f)).size);
      }
    }
  });
});

it('소리 점검 화면(public/sound-check.js)이 쓰는 회화 파일이 있다', () => {
  const js = readFileSync(resolve(__dirname, '../../public/sound-check.js'), 'utf8');
  const file = /'\/phrases\/([^']+\.mp3)'/.exec(js)?.[1];
  expect(file).toBeTruthy();
  expect(existsSync(resolve(DIR, file!))).toBe(true);
});
