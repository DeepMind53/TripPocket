import { describe, expect, it } from 'vitest';
import { firstUrl, reserveAppOf, reserveLink, withReserveLink } from './reserveLinks';

describe('reserveLinks', () => {
  it('공유 글에서 주소를 꺼내 어느 앱인지 안다', () => {
    expect(firstUrl('[네이버 지도]\n을지면옥\nhttps://naver.me/abc12 ')).toBe(
      'https://naver.me/abc12',
    );
    expect(firstUrl('주소 없음')).toBeNull();
    expect(reserveAppOf('https://naver.me/abc')).toBe('naver');
    expect(reserveAppOf('https://m.place.naver.com/restaurant/1/home')).toBe('naver');
    expect(reserveAppOf('https://booking.naver.com/booking/6/bizes/1')).toBe('naver');
    expect(reserveAppOf('https://app.catchtable.co.kr/ct/shop/abc')).toBe('catchtable');
    expect(reserveAppOf('https://www.tabling.co.kr/place/677c')).toBe('tabling');
    expect(reserveAppOf('https://evilnaver.com/x')).toBeNull();
    expect(reserveAppOf('http://naver.me/abc')).toBeNull();
    expect(reserveAppOf('https://example.com/naver.me')).toBeNull();
  });

  it('붙여 둔 링크가 있으면 그 주소, 없으면 이름으로 찾기', () => {
    const links = { catchtable: 'https://app.catchtable.co.kr/ct/shop/abc' };
    expect(reserveLink('catchtable', '을지면옥', links, 'a.b')).toEqual({
      web: 'https://app.catchtable.co.kr/ct/shop/abc',
      how: 'direct',
    });
    const naver = reserveLink('naver', '을지 면옥', links, 'trippocket.day');
    expect(naver.how).toBe('search');
    expect(naver.app).toBe(
      'nmap://search?query=%EC%9D%84%EC%A7%80%20%EB%A9%B4%EC%98%A5&appname=trippocket.day',
    );
    expect(naver.web).toBe(
      'https://map.naver.com/p/search/%EC%9D%84%EC%A7%80%20%EB%A9%B4%EC%98%A5',
    );
    expect(reserveLink('catchtable', '면옥', undefined, 'x').web).toContain(
      'keyword=%EB%A9%B4%EC%98%A5',
    );
    expect(reserveLink('tabling', '면옥', undefined, 'x')).toEqual({
      web: 'https://www.tabling.co.kr/search?keyword=%EB%A9%B4%EC%98%A5',
      how: 'search',
    });
  });

  it('링크 넣기·빼기', () => {
    const one = withReserveLink(undefined, 'naver', 'https://naver.me/a');
    expect(one).toEqual({ naver: 'https://naver.me/a' });
    expect(withReserveLink(one, 'naver', null)).toBeUndefined();
  });
});
