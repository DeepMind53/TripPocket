// vite.config.ts의 i18nSplit 플러그인이 ko.json을 나눠 만든 모듈
declare module 'virtual:ko-core' {
  const text: Record<string, unknown>;
  export default text;
}
declare module 'virtual:ko-rest' {
  const text: Record<string, unknown>;
  export default text;
}
