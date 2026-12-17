import { describe, expect, it } from 'vitest';
import {
  skyHeight,
  blossomOf,
  festivalOf,
  glowOf,
  isNightAt,
  mapleOf,
  moonAt,
  rainedWithin,
  skyExtras,
  type SkyInput,
} from './skyScene';

describe('달 모양 (2026-12-15)', () => {
  it('실제 보름·삭과 맞는다 (2026-03-03 개기월식 · 2026-02-17 금환일식)', () => {
    expect(moonAt(Date.UTC(2026, 2, 3, 11)).phase).toBe('full');
    expect(moonAt(Date.UTC(2026, 1, 17, 12)).phase).toBe('new');
    // 신월 4일 뒤 = 차오르는 초승달, 보름 4일 뒤 = 이지러지는 볼록달
    const cres = moonAt(Date.UTC(2026, 1, 21, 12));
    expect([cres.phase, cres.waxing]).toEqual(['crescent', true]);
    const gib = moonAt(Date.UTC(2026, 2, 7, 12));
    expect([gib.phase, gib.waxing]).toEqual(['gibbous', false]);
    // 상현 (신월 + 약 7.4일)
    expect(moonAt(Date.UTC(2026, 1, 24, 22)).phase).toBe('quarter');
  });
});

describe('밤', () => {
  it('일몰 뒤·일출 전이 밤, 해 시각이 없으면 고위도 겨울만', () => {
    const sun = { rise: '07:43', set: '17:19' };
    expect(isNightAt('17:19', sun, 12, 37)).toBe(true);
    expect(isNightAt('06:00', sun, 12, 37)).toBe(true);
    expect(isNightAt('12:00', sun, 12, 37)).toBe(false);
    expect(isNightAt('12:00', null, 12, 78)).toBe(true);
    expect(isNightAt('12:00', null, 6, 78)).toBe(false);
  });
});

describe('나라·계절', () => {
  it('벚꽃은 남쪽부터, 대만은 매화, 단풍은 가을', () => {
    expect(blossomOf('JP', '2027-03-28', 35.7)).toBe('sakura');
    expect(blossomOf('JP', '2027-03-28', 43)).toBeNull();
    expect(blossomOf('JP', '2027-05-05', 43)).toBe('sakura');
    expect(blossomOf('JP', '2027-02-01', 26.2)).toBe('sakura');
    expect(blossomOf('KR', '2027-04-05', 37.5)).toBe('sakura');
    expect(blossomOf('TW', '2027-02-01', 25)).toBe('plum');
    expect(blossomOf('FR', '2027-04-01', 48)).toBeNull();
    expect(blossomOf('NL', '2027-04-20', 52)).toBe('tulip');
    expect(blossomOf('AU', '2026-11-01', -33)).toBe('jacaranda');
    expect(blossomOf('MX', '2026-11-01', 19)).toBe('marigold');
    expect(mapleOf('KR', '2026-10-25', 37.5)).toBe(true);
    expect(mapleOf('JP', '2026-12-01', 35)).toBe(true);
    expect(mapleOf('AU', '2027-04-20', -33)).toBe(true);
  });

  it('명절 밤 풍경', () => {
    const full = moonAt(Date.UTC(2026, 10, 24, 12));
    expect(festivalOf('KR', '2026-09-25', true, full)).toBe('harvestMoon');
    expect(festivalOf('TW', '2027-02-20', true, full)).toBe('skyLantern');
    expect(festivalOf('VN', '2027-02-07', false, full)).toBe('redLantern');
    expect(festivalOf('TH', '2026-11-24', true, full)).toBe('krathong');
    expect(festivalOf('TH', '2027-04-14', false, full)).toBe('songkran');
    expect(festivalOf('FR', '2026-12-20', true, full)).toBe('twinkle');
    expect(festivalOf('JP', '2026-12-24', true, full)).toBe('twinkle');
    expect(festivalOf('JP', '2026-12-10', true, full)).toBeNull();
    expect(festivalOf('JP', '2026-12-31', true, full)).toBe('fireworks');
    expect(festivalOf('JP', '2027-08-01', true, full)).toBe('fireworks');
    expect(festivalOf('US', '2027-07-04', true, full)).toBe('fireworks');
    expect(festivalOf('US', '2026-10-31', true, full)).toBe('bats');
    expect(festivalOf('IN', '2026-11-08', true, full)).toBe('diya');
    expect(festivalOf('IN', '2027-03-22', false, full)).toBe('holi');
  });

  it('밤하늘·날씨 연출', () => {
    const base: SkyInput = {
      country: 'IS',
      date: '2026-12-14',
      lat: 64,
      night: true,
      moon: moonAt(Date.UTC(2026, 11, 14)),
      clearSky: true,
      wet: false,
      temp: -8,
      rainedRecently: false,
      now: '22:00',
      sun: { rise: '11:10', set: '15:30' },
    };
    expect(skyExtras(base)).toMatchObject({ meteors: 'many', aurora: true, frost: true });
    expect(skyExtras({ ...base, clearSky: false })).toMatchObject({
      meteors: 'none',
      aurora: false,
    });
    const day = { ...base, country: 'KR', lat: 37, night: false, temp: 34, rainedRecently: true };
    expect(skyExtras(day)).toMatchObject({
      rainbow: true,
      heat: true,
      frost: false,
      aurora: false,
    });
    // 비 오는 동안은 꽃잎·명절 풍경 없음
    expect(
      skyExtras({ ...base, country: 'JP', date: '2027-03-28', lat: 35, wet: true }).blossom,
    ).toBeNull();
    const summer = { ...base, country: 'JP', date: '2027-07-10', lat: 35, temp: 24 };
    expect(skyExtras(summer)).toMatchObject({ fireflies: true, satellite: true });
    expect(skyExtras({ ...summer, night: false, country: 'TR', now: '07:00' }).balloons).toBe(true);
    expect(glowOf('17:00', { rise: '07:40', set: '17:20' })).toBe('dusk');
    expect(glowOf('07:30', { rise: '07:40', set: '17:20' })).toBe('dawn');
    expect(glowOf('12:00', { rise: '07:40', set: '17:20' })).toBeNull();
    expect(rainedWithin([...Array(14).fill(0), 61, 0, 0], 16)).toBe(true);
    expect(rainedWithin([...Array(14).fill(0), 61, 0, 0, 0, 0], 19)).toBe(false);
  });
});

describe('도시별 배경 (2026-12-15)', () => {
  const base: SkyInput = {
    country: 'KR',
    date: '2027-04-01',
    lat: 33.5,
    night: false,
    moon: moonAt(Date.UTC(2027, 3, 1)),
    clearSky: true,
    wet: false,
    temp: 18,
    rainedRecently: false,
    now: '13:00',
    sun: { rise: '06:20', set: '18:55' },
    city: 'jeju',
  };
  it('제주 봄 = 유채꽃·갈매기·나비', () => {
    expect(skyExtras(base)).toMatchObject({ blossom: 'canola', seagulls: true, bugs: 'butterfly' });
  });
  it('도시 밤 풍경', () => {
    const night = { ...base, night: true, now: '20:03', date: '2027-01-10' };
    expect(skyExtras({ ...night, city: 'hongkong', country: 'HK' }).laser).toBe(true);
    expect(skyExtras({ ...night, city: 'paris', country: 'FR' }).sparkle).toBe(true);
    expect(skyExtras({ ...night, city: 'yeosu' }).harbor).toBe(true);
    expect(skyExtras({ ...night, city: 'ulaanbaatar', country: 'MN' }).milkyWay).toBe(true);
    expect(skyExtras({ ...night, city: 'pingxi', country: 'TW' }).festival).toBe('skyLantern');
    expect(
      skyExtras({ ...night, city: 'danang', country: 'VN', date: '2027-06-12' }).festival,
    ).toBe('fireworks');
    expect(skyExtras({ ...night, city: 'busan', date: '2027-05-10' }).festival).toBe(
      'paperLantern',
    );
    expect(
      skyExtras({ ...night, city: 'sapporo', country: 'JP', date: '2027-02-06' }).festival,
    ).toBe('iceLights');
  });
  it('공통: 여행 첫날 비행기, 열대 야자수, 가을 잠자리', () => {
    expect(skyExtras({ ...base, tripEdge: true }).plane).toBe(true);
    expect(skyExtras({ ...base, city: 'danang', country: 'VN', lat: 16 }).palms).toBe(true);
    expect(skyExtras({ ...base, date: '2027-09-20', city: 'seoul', lat: 37.5 }).bugs).toBe(
      'dragonfly',
    );
  });
});

describe('더한 배경·날씨 조합 (2026-12-16)', () => {
  const base: SkyInput = {
    country: 'KR',
    date: '2027-11-01',
    lat: 37.5,
    night: false,
    moon: moonAt(Date.UTC(2027, 10, 1)),
    clearSky: true,
    wet: false,
    temp: 12,
    rainedRecently: false,
    now: '13:00',
    sun: { rise: '06:50', set: '17:30' },
    city: 'seoul',
    sky: 'clear',
  };
  it('한국 계절 꽃과 도시 실루엣', () => {
    expect(skyExtras(base)).toMatchObject({ blossom: 'ginkgo', maple: true, landmark: 'namsan' });
    expect(skyExtras({ ...base, date: '2027-04-25' }).blossom).toBe('azalea');
    expect(skyExtras({ ...base, date: '2027-09-25' }).blossom).toBe('cosmos');
    expect(skyExtras({ ...base, city: 'busan', lat: 35.1, date: '2027-01-10' }).blossom).toBe(
      'camellia',
    );
    expect(skyExtras({ ...base, city: 'tokyo', country: 'JP', lat: 35.7 }).landmark).toBe(
      'skytree',
    );
    expect(skyExtras({ ...base, city: 'incheon' }).plane).toBe(true);
  });
  it('명절·밤하늘 더하기', () => {
    const night = { ...base, night: true, now: '21:00' };
    expect(skyExtras({ ...night, country: 'JP', city: 'kyoto', date: '2027-07-07' }).festival).toBe(
      'tanabata',
    );
    expect(skyExtras({ ...night, date: '2027-08-08' }).festival).toBe('tanabata');
    expect(
      skyExtras({ ...night, country: 'TW', city: 'taipei', date: '2027-09-15' }).festival,
    ).toBe('harvestMoon');
    expect(skyExtras({ ...base, date: '2027-02-06' }).festival).toBe('kites');
    expect(skyExtras({ ...night, date: '2027-12-24' }).santa).toBe(true);
    expect(skyExtras({ ...night, date: '2028-01-10' }).constellation).toBe('orion');
    expect(skyExtras({ ...night, date: '2028-12-31' }).eclipse).toBe(true);
    expect(skyExtras({ ...base, now: '17:20' }).eveningStar).toBe(true);
  });
  it('날씨와 어울리지 않는 것은 빠진다', () => {
    const night = { ...base, night: true, now: '21:00', date: '2027-12-24' };
    // 눈 오는 크리스마스 밤: 전구·산타·실루엣은 남고 별은 빠진다
    const snow = skyExtras({ ...night, sky: 'snow', clearSky: false, wet: true });
    expect(snow).toMatchObject({ festival: 'twinkle', santa: true, landmark: 'namsan' });
    expect(snow.constellation).toBeNull();
    // 비 오는 날: 꽃잎·나비 없이 실루엣만
    const rain = skyExtras({ ...base, sky: 'rain', clearSky: false, wet: true });
    expect(rain).toMatchObject({ blossom: null, maple: false, bugs: null, landmark: 'namsan' });
    // 뇌우 + 우박
    expect(
      skyExtras({ ...base, sky: 'storm', wet: true, clearSky: false, code: 96 }),
    ).toMatchObject({
      hail: true,
      landmark: 'namsan',
      blossom: null,
    });
    // 안개 낀 불꽃놀이 밤은 불꽃 없음
    expect(
      skyExtras({ ...night, date: '2027-12-31', sky: 'fog', clearSky: false }).festival,
    ).toBeNull();
  });
});

it('해·달 높이: 해 뜰 때·질 때 0, 한낮·한밤 1 (2026-12-17)', () => {
  const sun = { rise: '07:00', set: '17:00' };
  expect(skyHeight('07:00', sun)).toBe(0);
  expect(skyHeight('12:00', sun)).toBeCloseTo(1);
  expect(skyHeight('09:30', sun)).toBeCloseTo(Math.SQRT1_2);
  // 밤 14시간: 17:00 → 07:00, 한밤 = 00:00
  expect(skyHeight('00:00', sun)).toBeCloseTo(1);
  expect(skyHeight('17:00', sun)).toBe(0);
  expect(skyHeight('12:00', null)).toBe(0.8);
});
