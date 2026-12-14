/** 정보가 모자랄 때 찾아볼 곳: 국내 네이버, 해외 구글 */
export const eventSearchUrl = (query: string, domestic: boolean): string =>
  domestic
    ? `https://search.naver.com/search.naver?query=${encodeURIComponent(query)}`
    : `https://www.google.com/search?q=${encodeURIComponent(query)}`;
