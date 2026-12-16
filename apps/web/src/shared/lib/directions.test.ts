import { directionsLink, placeLink, regionOf } from './directions';

const ichiran = { name: '이치란 라멘', address: '신주쿠 3-34-11' };
const withCoords = { name: '센소지', coords: { lat: 35.7148, lng: 139.7967 } };

describe('길찾기 링크', () => {
  it('Google: 좌표가 없으면 이름+주소, 이동수단 매핑', () => {
    const { web, app } = directionsLink('google', 'walk', ichiran, 'trippocket.app');
    expect(app).toBeUndefined();
    expect(web).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=%EC%9D%B4%EC%B9%98%EB%9E%80%20%EB%9D%BC%EB%A9%98%20%EC%8B%A0%EC%A3%BC%EC%BF%A0%203-34-11&travelmode=walking',
    );
  });

  it('Google 길찾기: place_id가 있으면 이름으로(장소 고정), 없으면 좌표', () => {
    const { web } = directionsLink(
      'google',
      'transit',
      { ...withCoords, googlePlaceId: 'abc' },
      'x',
    );
    expect(web).toContain('destination=%EC%84%BC%EC%86%8C%EC%A7%80');
    expect(web).toContain('destination_place_id=abc');
    expect(web).toContain('travelmode=transit');
    expect(directionsLink('google', 'walk', withCoords, 'x').web).toContain(
      'destination=35.7148%2C139.7967',
    );
  });

  it('Google 지도 보기: 좌표 숫자 대신 장소 이름(+주소)으로 찾는다 (2026-10-27)', () => {
    // id가 있으면 이름 + 그 장소 id
    const { web } = placeLink(
      'google',
      { ...withCoords, address: '도쿄 다이토구', googlePlaceId: 'pid' },
      'x',
    );
    expect(decodeURIComponent(web)).toContain('query=센소지 도쿄 다이토구');
    expect(web).toContain('query_place_id=pid');
    expect(web).not.toContain('35.7148');
    // id 없이 좌표만 있으면 그 좌표 근처에서 이름으로 (다른 지점으로 가지 않게)
    expect(decodeURIComponent(placeLink('google', withCoords, 'x').web)).toBe(
      'https://www.google.com/maps/search/센소지/@35.7148,139.7967,17z',
    );
    expect(placeLink('google', { name: ' ', coords: { lat: 1, lng: 2 } }, 'x').web).toContain(
      'query=1%2C2',
    );
  });

  it('네이버: 좌표가 있으면 길찾기, 없으면 장소 검색', () => {
    expect(directionsLink('naver', 'car', withCoords, 'trippocket.app').app).toBe(
      'nmap://route/car?dlat=35.7148&dlng=139.7967&dname=%EC%84%BC%EC%86%8C%EC%A7%80&appname=trippocket.app',
    );
    const noCoords = directionsLink('naver', 'transit', ichiran, 'trippocket.app');
    expect(noCoords.app).toMatch(/^nmap:\/\/search\?query=/);
    expect(noCoords.web).toMatch(/^https:\/\/map\.naver\.com\/p\/search\//);
  });

  it('카카오: 이동수단 코드', () => {
    expect(directionsLink('kakao', 'transit', withCoords, 'x').app).toBe(
      'kakaomap://route?ep=35.7148,139.7967&by=PUBLICTRANSIT',
    );
    expect(directionsLink('kakao', 'walk', withCoords, 'x').app).toContain('by=FOOT');
  });

  it('지도에서 보기', () => {
    expect(placeLink('google', ichiran, 'x').web).toMatch(
      /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/,
    );
    expect(placeLink('kakao', ichiran, 'x').app).toMatch(/^kakaomap:\/\/search\?q=/);
  });
});

describe('국내 지도 검색어: 가게 이름 + 지역 (2026-12-17 "광어다" 제보)', () => {
  const gwang = { name: '광어다', address: '제주 서귀포시 표선면 민속해안로 73 광해수산' };
  it('주소에서 시·군·구·읍·면·동만 최대 2개', () => {
    expect(regionOf(gwang.address)).toBe('서귀포시 표선면');
    expect(regionOf('제주특별자치도 제주시 구좌읍 해맞이해안로 2196')).toBe('제주시 구좌읍');
    expect(regionOf('서울특별시 중구 을지로 123')).toBe('중구');
    expect(regionOf('신주쿠 3-34-11')).toBe('');
    expect(regionOf(undefined)).toBe('');
  });
  it('네이버·카카오는 긴 주소 대신 이름 + 지역으로 찾는다', () => {
    const q = encodeURIComponent('광어다 서귀포시 표선면');
    expect(placeLink('naver', gwang, 'x').web).toBe(`https://map.naver.com/p/search/${q}`);
    expect(placeLink('naver', gwang, 'x').app).toBe(`nmap://search?query=${q}&appname=x`);
    expect(placeLink('kakao', gwang, 'x').app).toBe(`kakaomap://search?q=${q}`);
    expect(directionsLink('naver', 'car', gwang, 'x').app).toContain(`query=${q}`);
  });
  it('지역을 못 찾으면 이름만, 이름이 없으면 주소', () => {
    expect(placeLink('naver', { name: '광어다', address: '73' }, 'x').web).toBe(
      `https://map.naver.com/p/search/${encodeURIComponent('광어다')}`,
    );
    expect(placeLink('naver', { name: ' ', address: '제주 서귀포시' }, 'x').web).toBe(
      `https://map.naver.com/p/search/${encodeURIComponent('제주 서귀포시')}`,
    );
  });
});
