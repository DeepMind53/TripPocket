import { L, type ArtDef } from './kit';

/**
 * 한국 도시 그림 (2026-12-13 사용자 요청 "이모지를 직접 그려서"): 앱에서 직접 그린 그림(벡터).
 * 그림체: 애니메이션풍(굵은 선 + 면 색), 일부 스케치풍(연필 선). 96×96 칸, 칸 크기로 줄여도 알아보게 큰 덩어리 위주
 */
export const KR_ART: Record<string, ArtDef> = {
  'k-palace': {
    name: '경복궁',
    emoji: '🏯',
    svg: `<path d="M14 84h68" ${L}/><path d="M22 84V56h52v28" fill="#e9dfcf" ${L}/><path d="M38 84V68c0-6 4-9 10-9s10 3 10 9v16" fill="#6b3b2a" ${L}/><path d="M18 56h60v-6H18z" fill="#c8453a" ${L}/><path d="M26 50h44v-6H26z" fill="#2e7d5b" ${L}/><path d="M8 46c8 1 12-2 16-4 10-5 16-10 24-18 8 8 14 13 24 18 4 2 8 5 16 4-6-6-12-8-18-10H26c-6 2-12 4-18 10z" fill="#4a4f5a" ${L}/><path d="M40 24h16" ${L}/><circle cx="48" cy="20" r="3" fill="#e8b41f" ${L}/>`,
  },
  'k-ntower': {
    name: '남산타워',
    emoji: '🗼',
    svg: `<path d="M6 86c10-14 22-20 42-20s32 6 42 20z" fill="#7cc36b" ${L}/><path d="M44 66V40h8v26" fill="#e9eef5" ${L}/><path d="M38 40h20l-3-8H41z" fill="#d84a3a" ${L}/><path d="M40 32h16v-6H40z" fill="#e9eef5" ${L}/><path d="M48 26V8" ${L}/><circle cx="48" cy="8" r="2.5" fill="#d84a3a" ${L}/><path d="M42 36h12" stroke="#fff" stroke-width="2"/><path d="M14 30l3 3M78 22l-2 4M70 40l3 2" stroke="#ffcf5a" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  'k-hanok': {
    name: '한옥 마을',
    emoji: '🏘️',
    svg: `<path d="M10 84h76" ${L}/><path d="M18 84V60h28v24M52 84V64h28v20" fill="#f3e6cc" ${L}/><path d="M28 84V72h8v12M62 84V74h8v10" fill="#8a5a36" ${L}/><path d="M6 62c6 0 10-2 14-5 6-5 10-9 12-14 2 5 6 9 12 14 4 3 8 5 14 5-6-5-10-7-16-7H22c-6 0-10 2-16 7z" fill="#5a5f6b" ${L}/><path d="M42 66c5 0 8-2 11-4 5-4 8-7 10-11 2 4 5 7 10 11 3 2 6 4 11 4-5-4-8-6-13-6H55c-5 0-8 2-13 6z" fill="#5a5f6b" ${L}/><path d="M20 70h8M38 70h4" stroke="#8a5a36" stroke-width="2"/>`,
  },
  'k-bibim': {
    name: '비빔밥',
    emoji: '🍚',
    svg: `<path d="M12 48h72c0 18-15 32-36 32S12 66 12 48z" fill="#3b3f48" ${L}/><path d="M20 58h56" stroke="#5b616c" stroke-width="2"/><ellipse cx="48" cy="48" rx="36" ry="10" fill="#f6efe2" ${L}/><path d="M18 48c4-6 10-8 16-8l-2 10z" fill="#e35a3a" stroke="#2b2b33" stroke-width="1.6"/><path d="M34 40c5-2 10-2 14 0l-4 9h-9z" fill="#6cb34a" stroke="#2b2b33" stroke-width="1.6"/><path d="M50 40c5 0 10 1 14 4l-8 6h-6z" fill="#f2b33d" stroke="#2b2b33" stroke-width="1.6"/><path d="M66 44c4 1 8 3 11 5l-10 3z" fill="#8b5a3c" stroke="#2b2b33" stroke-width="1.6"/><circle cx="46" cy="50" r="7" fill="#fff" ${L}/><circle cx="46" cy="50" r="3.2" fill="#f7b928"/><path d="M60 18l-6 26M68 20l-9 25" stroke="#b9925b" stroke-width="3" stroke-linecap="round"/>`,
  },
  'k-gwangan': {
    name: '광안대교',
    emoji: '🌉',
    svg: `<path d="M4 72h88v20H4z" fill="#2f5fa8"/><path d="M4 72h88" ${L}/><path d="M22 72V26M74 72V26" stroke="#2b2b33" stroke-width="4" stroke-linecap="round"/><path d="M22 28c8 22 22 30 26 30s18-8 26-30M4 40c8 8 14 14 18 16M92 40c-8 8-14 14-18 16" stroke="#2b2b33" stroke-width="1.8" fill="none"/><path d="M4 58h88" stroke="#2b2b33" stroke-width="3.4"/><path d="M8 58h80" stroke="#ff8bd0" stroke-width="1.4"/><path d="M30 46v12M40 52v6M56 52v6M66 46v12" stroke="#2b2b33" stroke-width="1"/><path d="M10 80h10M30 84h16M60 80h14" stroke="#ffd36e" stroke-width="2" stroke-linecap="round"/><circle cx="80" cy="14" r="5" fill="#ffe8a3"/>`,
  },
  'k-beach': {
    name: '해변',
    emoji: '🏖️',
    svg: `<path d="M4 66c14-6 26 4 44-2s28-8 44 0v28H4z" fill="#f4d99a" ${L}/><path d="M4 58c10-4 18 2 26 0s14-6 22-2 14 4 22 0 12-2 18 0v8c-6-2-12-4-18 0s-14 2-22-2-14-2-22 2-16 4-26 0z" fill="#3aa6d9" ${L}/><path d="M56 80L44 30" ${L}/><path d="M24 40c4-14 18-20 30-16s20 14 18 26c-8-8-18-10-24-8s-16 2-24-2z" fill="#ff6b4a" ${L}/><path d="M40 28c4 6 6 12 6 16M60 26c-2 8-4 14-6 18" stroke="#fff" stroke-width="2.4"/><circle cx="78" cy="16" r="7" fill="#ffd25a" ${L}/>`,
  },
  'k-surf': {
    name: '서핑',
    emoji: '🏄',
    svg: `<path d="M4 62c10-16 30-24 46-18 10 4 12 14 4 18 10 2 20-6 22-14 8 6 12 16 16 24v20H4z" fill="#2f8fd1" ${L}/><path d="M46 52c6-2 10 2 8 6" stroke="#fff" stroke-width="2.4"/><path d="M8 74c8-3 14 1 22-1M50 80c8-3 16 1 24-2" stroke="#bfe6ff" stroke-width="2.2" stroke-linecap="round"/><path d="M20 40c14-14 40-18 58-12-12 8-40 14-58 12z" fill="#ffd25a" ${L}/><path d="M26 38c14-6 32-9 46-9" stroke="#ff6b4a" stroke-width="2.4"/>`,
  },
  'k-hareubang': {
    name: '돌하르방',
    emoji: '🗿',
    svg: `<defs><pattern id="ak-pore" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="#5d6168"/><circle cx="5.5" cy="5" r=".6" fill="#5d6168"/></pattern></defs><path d="M24 88h40l-3-5H27z" fill="#6c7078" ${L}/><path d="M26 84c-3-14-2-28 2-36h32c4 8 5 22 2 36z" fill="#9aa0a8" ${L}/><path d="M26 84c-3-14-2-28 2-36h32c4 8 5 22 2 36z" fill="url(#ak-pore)" opacity=".7"/><path d="M27 58c4 6 12 8 22 6 2 0 3 3 1 4-9 3-18 1-24-5z" fill="#8c929a" ${L}/><path d="M61 66c-4 6-12 8-22 6-2 0-3 3-1 4 9 3 18 1 24-5z" fill="#8c929a" ${L}/><path d="M24 48c0-14 9-22 20-22s20 8 20 22c0 4-2 6-4 6H28c-2 0-4-2-4-6z" fill="#a4aab2" ${L}/><path d="M22 30c2-13 12-20 22-20s20 7 22 20c-6-3-14-4-22-4s-16 1-22 4z" fill="#7c828b" ${L}/><path d="M20 31c8-4 16-5 24-5s16 1 24 5" ${L}/><circle cx="35" cy="37" r="5.4" fill="#c4c9cf" ${L}/><circle cx="53" cy="37" r="5.4" fill="#c4c9cf" ${L}/><circle cx="36" cy="38" r="1.8" fill="#262830"/><circle cx="54" cy="38" r="1.8" fill="#262830"/><path d="M44 39c-4 4-5 8-3 10h6c2-2 1-6-3-10z" fill="#b4bac1" ${L}/><path d="M37 50c4 3 10 3 14 0" ${L}/><circle cx="76" cy="76" r="10" fill="#ff9a1f" ${L}/><path d="M77 61c4-4 10-3 11 0-4 3-8 3-11 0z" fill="#4caf50" ${L}/>`,
  },
  'k-tangerine': {
    name: '감귤',
    emoji: '🍊',
    svg: `<circle cx="36" cy="58" r="22" fill="#ff9a1f" ${L}/><circle cx="64" cy="64" r="18" fill="#ffab3a" ${L}/><path d="M24 50c3-5 8-8 13-8M56 58c2-4 6-6 10-6" stroke="#ffd59a" stroke-width="3" stroke-linecap="round"/><path d="M36 36c0-5 2-8 5-10" ${L}/><path d="M40 28c6-8 18-8 22-2-7 6-16 7-22 2z" fill="#4caf50" ${L}/><path d="M44 28c5-1 10-1 14 0" stroke="#2e7d32" stroke-width="1.4"/><circle cx="36" cy="38" r="2" fill="#7a5a1d"/><circle cx="64" cy="47" r="2" fill="#7a5a1d"/>`,
  },
  'k-hallasan': {
    name: '한라산',
    emoji: '🌋',
    svg: `<path d="M4 86l22-34c6-8 10-14 16-16h12c6 2 10 8 16 16l22 34z" fill="#5f9e5a" ${L}/><path d="M36 38c4-4 8-4 12-2s8 2 12-2" ${L}/><path d="M36 38h24c2 4 4 8 8 12-8-2-14-2-20 0s-12 2-20 0c4-4 6-8 8-12z" fill="#eef3f7" ${L}/><path d="M18 74c6-2 10 2 16 0M60 70c6-2 10 2 16 0" stroke="#3f7a3c" stroke-width="2"/><path d="M14 22c4-6 12-6 16 0 4-2 8 0 8 4H12c0-2 0-3 2-4z" fill="#fff" ${L}/><path d="M60 16c3-5 10-5 13 0 3-1 6 1 6 4H58c0-2 1-3 2-4z" fill="#fff" ${L}/>`,
  },
  'k-waterfall': {
    name: '폭포',
    emoji: '💦',
    svg: `<path d="M8 16h26v60H8zM62 16h26v60H62z" fill="#7a8a6a" ${L}/><path d="M34 16h28v54H34z" fill="#bfe6ff" ${L}/><path d="M40 20v44M48 18v48M56 20v42" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M4 76c8-6 16-6 22 0 6-5 14-5 22 0 8-5 16-5 22 0 6-5 14-5 22 0v14H4z" fill="#3aa6d9" ${L}/><circle cx="34" cy="72" r="4" fill="#fff"/><circle cx="60" cy="72" r="5" fill="#fff"/><circle cx="48" cy="74" r="6" fill="#fff"/><path d="M8 16c4-6 10-8 18-6M70 10c6-2 12 0 18 6" fill="#4f8a43" ${L}/>`,
  },
  'k-coffee': {
    name: '강릉 커피',
    emoji: '☕',
    svg: `<path d="M18 40h48v20c0 14-10 22-24 22S18 74 18 60z" fill="#fff6ea" ${L}/><path d="M66 46h6c6 0 9 4 9 8s-3 8-9 8h-6" ${L}/><ellipse cx="42" cy="40" rx="24" ry="6" fill="#7a4a2a" ${L}/><path d="M36 39c3-2 9-2 12 0-3 2-9 2-12 0z" fill="#f3d9b5"/><path d="M12 84h64" ${L}/><g stroke="#9aa3ad" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".75"><path d="M32 30c-3-4 3-6 0-10s3-6 0-9"/><path d="M44 28c-3-4 3-6 0-10s3-6 0-9"/></g><path d="M24 56c2 6 6 10 12 12" stroke="#fff" stroke-width="2.4"/>`,
  },
  'k-sunrise': {
    name: '바다 해돋이',
    emoji: '🌅',
    svg: `<path d="M4 4h88v52H4z" fill="#ffd3a1"/><path d="M4 30h88v26H4z" fill="#ffb27a"/><circle cx="48" cy="56" r="18" fill="#ff6b3a" ${L}/><path d="M4 56h88v34H4z" fill="#2f6fb5" ${L}/><path d="M30 64h36M36 70h24M42 76h12" stroke="#ff9a5a" stroke-width="2.6" stroke-linecap="round"/><path d="M48 32v-8M30 38l-5-5M66 38l5-5" stroke="#ff6b3a" stroke-width="2.6" stroke-linecap="round"/><path d="M14 18c3-2 6 0 8-2M70 14c3-2 6 0 8-2" ${L}/>`,
  },
  'k-cheomseong': {
    name: '첨성대',
    emoji: '🏛️',
    svg: `<defs><filter id="ak-pc" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.5" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.5"/></filter></defs><circle cx="74" cy="20" r="9" fill="#f3e3a6" opacity=".8"/><path d="M28 80c2-18 6-34 11-50h18c5 16 9 32 11 50z" fill="#e7d6b3"/><path d="M20 80h56v6H20zM16 86h64v5H16z" fill="#d8c7a4"/><g filter="url(#ak-pc)" fill="none" stroke="#2f2a24" stroke-linecap="round" stroke-linejoin="round"><path d="M28 80c2-18 6-34 11-50M68 80c-2-18-6-34-11-50" stroke-width="2"/><g stroke-width="1"><path d="M29 76h38M30 71h36M31 66h34M32 61h32M33 56h30M35 51h26M36 46h24M37 41h22M38 36h20M39 32h18"/><path d="M34 76v-5M44 76v-5M54 76v-5M63 76v-5M39 71v-5M49 71v-5M59 71v-5M36 61v-5M46 61v-5M56 61v-5M41 56v-5M51 56v-5M40 46v-5M50 46v-5M45 41v-5M53 36v-4"/></g><path d="M43 50h10v8H43z" stroke-width="1.8"/><path d="M35 30h26v-5H35zM38 25v-4h20v4M38 21h20" stroke-width="1.8"/><path d="M20 80h56v6H20zM16 86h64v5H16z" stroke-width="1.8"/></g><path d="M44 51h8v6h-8z" fill="#3a332b"/>`,
  },
  'k-hwaseong': {
    name: '수원화성',
    emoji: '🏯',
    svg: `<defs><filter id="ak-ph" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/></filter></defs><path d="M12 56h72v30H12z" fill="#e6e1d7"/><path d="M20 40c10-1 18-4 28-11 10 7 18 10 28 11v8H20z" fill="#7b7f86" opacity=".6"/><path d="M24 48h48v8H24z" fill="#c8513d" opacity=".6"/><path d="M38 86V73c0-7 4-11 10-11s10 4 10 11v13z" fill="#4a3f36" opacity=".5"/><g filter="url(#ak-ph)" fill="none" stroke="#2f2c28" stroke-linecap="round" stroke-linejoin="round"><path d="M12 86V56h72v30" stroke-width="2"/><path d="M12 56v-5h6v5M24 56v-5h6v5M66 56v-5h6v5M78 56v-5h6v5" stroke-width="1.6"/><path d="M12 64h72M12 72h20M64 72h20M12 80h20M64 80h20M22 56v8M74 56v8M20 72v8M76 72v8" stroke-width="1"/><path d="M36 86V73c0-8 5-13 12-13s12 5 12 13v13" stroke-width="2"/><path d="M26 56v-8M37 56v-8M48 56v-8M59 56v-8M70 56v-8" stroke-width="1.6"/><path d="M14 42c6 1 9-1 12-2 8-2 15-5 22-11 7 6 14 9 22 11 3 1 6 3 12 2" stroke-width="2.2"/><path d="M42 29h12" stroke-width="2"/><path d="M80 42V22" stroke-width="1.6"/></g><path d="M80 22l9 3-9 4z" fill="#e8b41f" stroke="#2f2c28" stroke-width="1"/>`,
  },
  'k-cablecar': {
    name: '케이블카',
    emoji: '🚡',
    svg: `<path d="M4 20l88 22" ${L}/><path d="M48 31v10" ${L}/><path d="M28 44h40c4 0 6 2 6 6v22c0 4-2 6-6 6H28c-4 0-6-2-6-6V50c0-4 2-6 6-6z" fill="#ff6b4a" ${L}/><path d="M28 50h16v12H28zM52 50h16v12H52z" fill="#bfe6ff" ${L}/><path d="M22 68h52" stroke="#fff" stroke-width="2.4"/><path d="M4 90c10-8 20-12 30-10s18 8 30 6 20-6 28-4v8H4z" fill="#2f8fd1" ${L}/>`,
  },
  'k-nightsea': {
    name: '여수 밤바다',
    emoji: '🌃',
    svg: `<path d="M4 4h88v56H4z" fill="#1d2a5a"/><circle cx="70" cy="18" r="7" fill="#fff3b0"/><circle cx="20" cy="14" r="1.2" fill="#fff"/><circle cx="44" cy="22" r="1" fill="#fff"/><path d="M4 60c8-6 16-8 22-4l6-14h8l4 10 8-6 6 10 10-4 8 8h16v4z" fill="#2b3566"/><path d="M14 52h3v-6h-3zM38 48h2v-4h-2zM58 52h3v-5h-3z" fill="#ffd36e"/><path d="M4 60h88v30H4z" fill="#203b7a" ${L}/><path d="M12 66h14M40 70h22M66 66h18M20 76h12M50 80h20" stroke="#ffd36e" stroke-width="2" stroke-linecap="round" opacity=".9"/><path d="M14 72h8M70 76h10" stroke="#ff8bd0" stroke-width="2" stroke-linecap="round"/>`,
  },
  'k-turtleship': {
    name: '거북선',
    emoji: '🚢',
    svg: `<path d="M4 76c10-4 18 2 28-2s18-4 28 0 18 4 32 0v16H4z" fill="#2f8fd1" ${L}/><path d="M14 66h66l-6 10H20z" fill="#8a5a36" ${L}/><path d="M18 66c4-14 16-22 30-22s26 8 30 22z" fill="#5a6b4a" ${L}/><path d="M26 58l4-4 4 4M38 52l4-4 4 4M50 52l4-4 4 4M62 58l4-4 4 4" stroke="#d8dbe0" stroke-width="1.6"/><path d="M80 62c6-4 10-2 10 2s-4 6-8 4" fill="#c8453a" ${L}/><circle cx="85" cy="63" r="1.2" fill="#fff"/><path d="M24 70h4M34 70h4M44 70h4M54 70h4M64 70h4" stroke="#f2c94c" stroke-width="2.4"/>`,
  },
  'k-gimbap': {
    name: '충무김밥',
    emoji: '🍙',
    svg: `<ellipse cx="48" cy="64" rx="38" ry="14" fill="#e9eef5" ${L}/><g ${L}><rect x="18" y="46" width="16" height="22" rx="6" fill="#22323a"/><rect x="38" y="44" width="16" height="22" rx="6" fill="#22323a"/><rect x="58" y="46" width="16" height="22" rx="6" fill="#22323a"/></g><path d="M21 50h10M41 48h10M61 50h10" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M62 70c4-6 12-6 16-2l-4 6z" fill="#e35a3a" ${L}/><path d="M18 72c3-4 8-4 11 0l-5 4z" fill="#f2b33d" ${L}/>`,
  },
  'k-island': {
    name: '섬',
    emoji: '🏝️',
    svg: `<path d="M4 66c10-4 18 2 28-2s18-4 28 0 18 4 32 0v24H4z" fill="#3aa6d9" ${L}/><path d="M20 66c4-12 14-18 28-18s24 6 28 18z" fill="#f4d99a" ${L}/><path d="M48 50c0-12-2-22 4-34" ${L}/><path d="M52 18c-8-6-18-4-22 2 8-2 14 0 22-2zM52 18c6-8 18-8 22-2-8 0-14 0-22 2zM52 18c-2-8 4-14 10-14-2 6-6 10-10 14zM52 18c8 2 16 8 16 16-6-4-12-10-16-16z" fill="#4caf50" ${L}/><path d="M12 76h12M64 80h16" stroke="#bfe6ff" stroke-width="2.2" stroke-linecap="round"/>`,
  },
  'k-terrace': {
    name: '다랭이 논',
    emoji: '🌾',
    svg: `<path d="M4 4h88v40H4z" fill="#bfe6ff"/><path d="M4 30c20-6 40-6 88 4v12H4z" fill="#2f8fd1"/><g ${L}><path d="M4 44c24-4 52-2 88 4v10c-36-6-64-8-88-4z" fill="#a6d16a"/><path d="M4 54c24-4 52-2 88 4v10c-36-6-64-8-88-4z" fill="#8cc152"/><path d="M4 64c24-4 52-2 88 4v10c-36-6-64-8-88-4z" fill="#a6d16a"/><path d="M4 74c24-4 52-2 88 4v14H4z" fill="#7fb245"/></g><path d="M74 36h10l-5-6z" fill="#f3e6cc" ${L}/>`,
  },
  'k-reeds': {
    name: '갈대·두루미',
    emoji: '🌾',
    svg: `<path d="M4 70h88v20H4z" fill="#8ab6d6"/><g stroke="#b8893f" stroke-width="2" stroke-linecap="round"><path d="M12 88V50M20 88V44M28 88V54M70 88V48M78 88V42M86 88V52"/></g><g fill="#e6c27a" ${L}><path d="M12 50c-3-6-1-12 2-14 2 4 1 10-2 14zM20 44c-3-6-1-12 2-14 2 4 1 10-2 14zM70 48c-3-6-1-12 2-14 2 4 1 10-2 14zM78 42c-3-6-1-12 2-14 2 4 1 10-2 14z"/></g><path d="M38 56c4-8 14-10 20-6l8-14c2-2 5-1 4 2l-6 14c4 6 2 14-6 16H40c-4-2-4-8-2-12z" fill="#fff" ${L}/><path d="M66 36l4-2" stroke="#d84a3a" stroke-width="3" stroke-linecap="round"/><path d="M42 68l-2 14M52 68l2 14" ${L}/><path d="M50 62c4 0 8-2 10-6" stroke="#2b2b33" stroke-width="3"/>`,
  },
  'k-octopus': {
    name: '세발낙지',
    emoji: '🐙',
    svg: `<path d="M26 44c0-16 10-26 22-26s22 10 22 26c0 8-4 12-8 14H34c-4-2-8-6-8-14z" fill="#e06a8a" ${L}/><circle cx="40" cy="40" r="5" fill="#fff" ${L}/><circle cx="56" cy="40" r="5" fill="#fff" ${L}/><circle cx="41" cy="41" r="2" fill="#2b2b33"/><circle cx="57" cy="41" r="2" fill="#2b2b33"/><path d="M42 50c4 3 8 3 12 0" ${L}/><g fill="none" stroke="#2b2b33" stroke-width="6" stroke-linecap="round"><path d="M34 58c-6 6-14 8-20 4M40 58c-2 10-6 18-14 20M48 58c0 10 0 18 4 24M56 58c4 8 8 14 16 16M62 58c6 4 14 4 20 0"/></g><g fill="none" stroke="#e06a8a" stroke-width="3.6" stroke-linecap="round"><path d="M34 58c-6 6-14 8-20 4M40 58c-2 10-6 18-14 20M48 58c0 10 0 18 4 24M56 58c4 8 8 14 16 16M62 58c6 4 14 4 20 0"/></g><path d="M34 30c4-6 10-8 14-8" stroke="#ffc1d2" stroke-width="3" stroke-linecap="round"/>`,
  },
  'k-apple': {
    name: '사과',
    emoji: '🍎',
    svg: `<path d="M48 30c-8-6-24-4-28 10-4 16 6 38 18 40 4 0 6-2 10-2s6 2 10 2c12-2 22-24 18-40-4-14-20-16-28-10z" fill="#e2453a" ${L}/><path d="M48 30c0-8 2-14 6-18" ${L}/><path d="M52 18c6-8 18-6 20 0-8 4-14 4-20 0z" fill="#4caf50" ${L}/><path d="M28 44c2-6 6-8 10-8" stroke="#ffb3a8" stroke-width="3.4" stroke-linecap="round"/>`,
  },
  'k-jajang': {
    name: '짜장면',
    emoji: '🍜',
    svg: `<path d="M10 50h76c0 17-15 30-38 30S10 67 10 50z" fill="#fdfaf3" ${L}/><path d="M16 60h64" stroke="#d84a3a" stroke-width="3"/><path d="M38 80h20l-2 6H40z" fill="#e9e1d2" ${L}/><ellipse cx="48" cy="50" rx="38" ry="10" fill="#f2d07a" ${L}/><path d="M24 48c6-6 20-8 30-6 10 2 16 6 18 10-10 4-36 4-48-4z" fill="#3a2418" ${L}/><path d="M34 46h4M46 44h5M58 47h4" stroke="#6b4a2a" stroke-width="2.4" stroke-linecap="round"/><path d="M44 40c4-3 8-3 12 0" stroke="#7cc36b" stroke-width="3" stroke-linecap="round"/><g stroke="#7a4a2a" stroke-width="3" stroke-linecap="round"><path d="M70 18L54 50"/><path d="M78 21L60 52"/></g>`,
  },
  'k-plane': {
    name: '공항',
    emoji: '✈️',
    svg: `<path d="M10 78h76" stroke="#9aa3ad" stroke-width="2.4" stroke-dasharray="8 6"/><path d="M14 56l14 2 22-26c3-4 8-4 10-2 2 2 2 6-2 10L36 62l2 18-6 2-8-16-12-2z" fill="#f4f7fb" ${L}/><path d="M50 40l26 4c4 0 4 6 0 6l-20 2z" fill="#2f6bff" ${L}/><path d="M22 60l-8 10" stroke="#2f6bff" stroke-width="4" stroke-linecap="round"/><circle cx="76" cy="20" r="6" fill="#ffd25a"/><path d="M12 28c4-4 10-4 14 0 3-2 6 0 6 3H10c0-2 1-3 2-3z" fill="#fff" ${L}/>`,
  },
  'k-chicken': {
    name: '통닭',
    emoji: '🍗',
    svg: `<path d="M18 58c-6-14 6-30 24-30 16 0 26 10 26 22 0 14-12 24-26 24-10 0-20-6-24-16z" fill="#d98a3a" ${L}/><path d="M64 46l14-10c4-3 8 1 6 5 4 0 6 5 2 7l-16 6z" fill="#e8a55a" ${L}/><path d="M28 44c4-6 10-8 16-8" stroke="#f7c98a" stroke-width="3.4" stroke-linecap="round"/><path d="M30 56c2 2 6 2 8 0M44 60c2 2 6 2 8 0M36 66c2 2 6 2 8 0" stroke="#a8622a" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="48" cy="80" rx="36" ry="6" fill="#e9eef5" ${L}/>`,
  },
  'k-galbi': {
    name: '갈비',
    emoji: '🥩',
    svg: `<circle cx="48" cy="58" r="32" fill="#4a4f5a" ${L}/><g stroke="#2b2f36" stroke-width="2"><path d="M20 50h56M18 60h60M20 70h56"/></g><path d="M24 50c4-8 16-12 26-10s20 8 22 16c-6 6-20 10-32 8s-18-6-16-14z" fill="#b5523a" ${L}/><path d="M30 48c8-4 20-4 30 0M32 56c8-2 18-2 26 0" stroke="#e48a6a" stroke-width="2.4" stroke-linecap="round"/><path d="M60 40h14c3 0 4 3 2 5l-12 2z" fill="#f3e6cc" ${L}/><g stroke="#ff8a3a" stroke-width="2.2" stroke-linecap="round" opacity=".8"><path d="M30 22c-3-4 3-6 0-10"/><path d="M48 20c-3-4 3-6 0-10"/><path d="M66 22c-3-4 3-6 0-10"/></g>`,
  },
  'k-tent': {
    name: '캠핑',
    emoji: '🏕️',
    svg: `<path d="M4 4h88v66H4z" fill="#dff1e2"/><path d="M4 62l20-26 14 16 18-28 36 38v8H4z" fill="#7fb07a"/><path d="M14 82l26-44 26 44z" fill="#ff8a3a" ${L}/><path d="M40 38v44M34 82l6-14 6 14" fill="#a8462a" ${L}/><path d="M4 82h88" ${L}/><g ${L}><path d="M72 82l6-14 6 14z" fill="#3f7a3c"/><path d="M74 72l4-10 4 10z" fill="#4f8a43"/></g><path d="M58 80c2-6 6-6 8 0" fill="#ffd25a" ${L}/>`,
  },
  'k-dakgalbi': {
    name: '닭갈비',
    emoji: '🍲',
    svg: `<ellipse cx="48" cy="58" rx="40" ry="26" fill="#3b3f48" ${L}/><ellipse cx="48" cy="54" rx="34" ry="19" fill="#d8452e" ${L}/><g ${L}><path d="M26 52c4-6 12-6 14 0-4 4-10 4-14 0z" fill="#f1d07a"/><path d="M52 46c6-4 14-2 14 4-6 2-10 2-14-4z" fill="#f1d07a"/><path d="M40 60c4-4 10-2 10 2-4 2-8 2-10-2z" fill="#f1d07a"/></g><path d="M58 60c4-2 8-2 12 0M30 44c3-2 6-2 9 0" stroke="#7cc36b" stroke-width="3" stroke-linecap="round"/><path d="M44 50c2-2 6-2 8 0" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M8 56H2M88 56h6" stroke="#2b2b33" stroke-width="4" stroke-linecap="round"/>`,
  },
  'k-ski': {
    name: '스키',
    emoji: '⛷️',
    svg: `<path d="M4 4h88v88H4z" fill="#dfefff"/><path d="M4 50l30-34 22 26 14-12 22 24v38H4z" fill="#fff" ${L}/><path d="M24 30l10-14 8 10-6-2-4 6z" fill="#cfe3f5"/><path d="M16 88l70-30" stroke="#2f6bff" stroke-width="3" stroke-linecap="round"/><path d="M20 90l70-30" stroke="#2f6bff" stroke-width="3" stroke-linecap="round" opacity=".5"/><circle cx="54" cy="52" r="5" fill="#ffd25a" ${L}/><path d="M52 58l-8 12 10 2-2 10M54 62l12-6" fill="none" stroke="#e2453a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M40 62l30-14" ${L}/>`,
  },
  'k-sheep': {
    name: '양떼목장',
    emoji: '🐑',
    svg: `<path d="M4 64c20-10 50-10 88 0v28H4z" fill="#8cc152" ${L}/><g fill="#fff" ${L}><circle cx="32" cy="46" r="9"/><circle cx="44" cy="40" r="10"/><circle cx="58" cy="44" r="10"/><circle cx="50" cy="54" r="10"/><circle cx="36" cy="56" r="9"/></g><path d="M22 46c-6 0-10 4-10 8s4 6 8 4l4-8z" fill="#3b3f48" ${L}/><circle cx="17" cy="51" r="1.4" fill="#fff"/><path d="M36 64v12M54 64v12" stroke="#3b3f48" stroke-width="4" stroke-linecap="round"/><path d="M76 20c3-4 8-4 11 0 2-1 5 0 5 3H74c0-1 1-2 2-3z" fill="#fff" ${L}/>`,
  },
  'k-potato': {
    name: '감자',
    emoji: '🥔',
    svg: `<path d="M18 52c-2-16 12-26 28-26s30 8 30 22-10 28-28 28-28-10-30-24z" fill="#c89a5a" ${L}/><path d="M50 60c-2-10 8-16 18-16s16 6 16 14-6 16-16 16-16-6-18-14z" fill="#d6aa6a" ${L}/><g fill="#8a6a3a"><circle cx="34" cy="42" r="1.8"/><circle cx="46" cy="52" r="1.6"/><circle cx="28" cy="58" r="1.6"/><circle cx="66" cy="58" r="1.6"/><circle cx="72" cy="66" r="1.4"/></g><path d="M28 36c4-4 10-6 14-6" stroke="#f1d4a6" stroke-width="3" stroke-linecap="round"/>`,
  },
  'k-railbike': {
    name: '레일바이크',
    emoji: '🚲',
    svg: `<path d="M4 80h88M4 86h88" ${L}/><path d="M10 80v6M24 80v6M38 80v6M52 80v6M66 80v6M80 80v6" stroke="#8a5a36" stroke-width="3"/><path d="M20 66h56v6H20z" fill="#2f6bff" ${L}/><circle cx="28" cy="74" r="6" fill="#fff" ${L}/><circle cx="68" cy="74" r="6" fill="#fff" ${L}/><path d="M36 66l4-14h8l6 14M60 66l2-10" ${L}/><circle cx="44" cy="44" r="5" fill="#ffd25a" ${L}/><path d="M40 52h10" stroke="#e2453a" stroke-width="5" stroke-linecap="round"/><path d="M4 60c14-10 30-20 44-20s34 10 44 20" stroke="#7fb07a" stroke-width="10" opacity=".5" stroke-linecap="round"/>`,
  },
  'k-paraglide': {
    name: '패러글라이딩',
    emoji: '🪂',
    svg: `<path d="M14 36c8-18 60-18 68 0-12-6-56-6-68 0z" fill="#ff6b4a" ${L}/><path d="M30 26c4 4 4 8 4 10M48 22v14M66 26c-4 4-4 8-4 10" stroke="#fff" stroke-width="2"/><path d="M16 36l28 26M80 36L52 62M34 36l12 26M62 36L50 62" stroke="#2b2b33" stroke-width="1.2"/><circle cx="48" cy="64" r="4.5" fill="#ffd25a" ${L}/><path d="M44 68h8l-2 8h-4z" fill="#2f6bff" ${L}/><path d="M4 92l22-22 14 10 18-18 34 30z" fill="#5f9e5a" ${L}/><path d="M40 84c6-2 14-2 20 0" stroke="#3aa6d9" stroke-width="4" stroke-linecap="round"/>`,
  },
  'k-garlic': {
    name: '마늘',
    emoji: '🧄',
    svg: `<path d="M48 22c-4 10-26 20-26 40 0 14 12 22 26 22s26-8 26-22c0-20-22-30-26-40z" fill="#f6f1e6" ${L}/><path d="M48 22v-8M44 14c2-2 6-2 8 0" ${L}/><path d="M48 32c-6 12-10 28-6 50M48 32c6 12 10 28 6 50M38 40c-8 10-10 26-4 40M58 40c8 10 10 26 4 40" stroke="#d9cdb6" stroke-width="2" fill="none"/><path d="M30 60c0-8 4-14 8-18" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><path d="M38 84c4 4 16 4 20 0" stroke="#b8a27a" stroke-width="2"/>`,
  },
  'k-hahoe': {
    name: '하회탈',
    emoji: '🎭',
    svg: `<path d="M20 40c0-18 12-28 28-28s28 10 28 28c0 12-2 22-6 30-4 10-12 16-22 16s-18-6-22-16c-4-8-6-18-6-30z" fill="#e9cf9a" ${L}/><path d="M28 40c4-6 10-6 14 0M54 40c4-6 10-6 14 0" ${L}/><path d="M28 42c4 3 10 3 14 0M54 42c4 3 10 3 14 0" stroke="#2b2b33" stroke-width="3"/><path d="M46 48c-2 4-2 8 2 10 4-2 4-6 2-10" ${L}/><path d="M28 62c6 10 14 14 20 14s14-4 20-14c-6 4-12 6-20 6s-14-2-20-6z" fill="#7a3a2a" ${L}/><path d="M30 30c4-2 8-2 12 0M54 30c4-2 8-2 12 0" stroke="#7a5a3a" stroke-width="2.4" stroke-linecap="round"/><circle cx="30" cy="52" r="4" fill="#f0a08a" opacity=".7"/><circle cx="66" cy="52" r="4" fill="#f0a08a" opacity=".7"/>`,
  },
  'k-whale': {
    name: '고래',
    emoji: '🐋',
    svg: `<path d="M4 70c10-4 18 2 28-2s18-4 28 0 18 4 32 0v22H4z" fill="#2f8fd1" ${L}/><path d="M14 54c4-16 22-24 42-20 14 3 22 12 24 20-8 10-28 14-44 12S10 62 14 54z" fill="#3a6fa8" ${L}/><path d="M78 52l10-12c2 6 2 12-2 16 4 2 6 6 4 10-6-2-10-6-12-10z" fill="#3a6fa8" ${L}/><path d="M20 60c12 6 34 8 52 0" fill="#bfd9f0" ${L}/><circle cx="26" cy="48" r="2" fill="#2b2b33"/><path d="M34 28c-2-6 2-10 4-12M34 28c4-6 8-6 12-6M34 28c-6-4-10-2-12 0" stroke="#bfe6ff" stroke-width="2.6" stroke-linecap="round"/>`,
  },
  'k-crab': {
    name: '대게',
    emoji: '🦀',
    svg: `<ellipse cx="48" cy="56" rx="24" ry="16" fill="#e2453a" ${L}/><path d="M30 46c-6-8-6-16 0-20l4 6 2-6c6 4 6 12 0 18" fill="#e2453a" ${L}/><path d="M66 46c6-8 6-16 0-20l-4 6-2-6c-6 4-6 12 0 18" fill="#e2453a" ${L}/><g stroke="#2b2b33" stroke-width="5" stroke-linecap="round"><path d="M28 62l-14 8-6 12M30 68l-10 14M66 62l14 8 6 12M64 68l10 14"/></g><g stroke="#e2453a" stroke-width="2.6" stroke-linecap="round"><path d="M28 62l-14 8-6 12M30 68l-10 14M66 62l14 8 6 12M64 68l10 14"/></g><circle cx="42" cy="44" r="3" fill="#fff" ${L}/><circle cx="54" cy="44" r="3" fill="#fff" ${L}/><path d="M36 54c4-4 8-4 12-4" stroke="#ffb3a8" stroke-width="3" stroke-linecap="round"/>`,
  },
  'k-bread': {
    name: '튀김소보로',
    emoji: '🥐',
    svg: `<ellipse cx="48" cy="78" rx="36" ry="7" fill="#e9eef5" ${L}/><path d="M16 66c-2-20 14-34 32-34s34 14 32 34c-6 8-20 12-32 12s-26-4-32-12z" fill="#d89a4a" ${L}/><g fill="#f3c77a" stroke="#a8622a" stroke-width="1.2"><circle cx="30" cy="52" r="5"/><circle cx="42" cy="44" r="5"/><circle cx="56" cy="44" r="5"/><circle cx="66" cy="54" r="5"/><circle cx="48" cy="56" r="5"/><circle cx="36" cy="62" r="4.5"/><circle cx="60" cy="64" r="4.5"/></g><path d="M74 18l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#ffd25a" ${L}/>`,
  },
  'k-chestnut': {
    name: '밤',
    emoji: '🌰',
    svg: `<path d="M48 18c10 8 30 20 30 40 0 14-12 24-30 24S18 72 18 58c0-20 20-32 30-40z" fill="#8a4a2a" ${L}/><path d="M22 64c8 4 18 6 26 6s18-2 26-6c0 10-10 18-26 18S22 74 22 64z" fill="#e6c79a" ${L}/><path d="M34 36c4-6 8-10 12-12" stroke="#c07a4a" stroke-width="3.4" stroke-linecap="round"/><path d="M48 18v-6" ${L}/>`,
  },
  'k-crown': {
    name: '금관',
    emoji: '👑',
    svg: `<path d="M16 66h64v14H16z" fill="#f2c94c" ${L}/><path d="M22 66V30l6 8v28M44 66V18l4 6 4-6v48M68 66V30l6 8v28" fill="#f2c94c" ${L}/><path d="M24 34l-4-4M28 46l-6-2M46 30l-4-2M50 30l4-2M70 34l4-4M68 46l6-2" ${L}/><g fill="#4caf50" ${L}><path d="M30 80c-2 4-2 8 0 10 2-2 2-6 0-10zM48 80c-2 4-2 8 0 10 2-2 2-6 0-10zM66 80c-2 4-2 8 0 10 2-2 2-6 0-10z"/></g><g fill="#fff3b0"><circle cx="28" cy="73" r="2"/><circle cx="40" cy="73" r="2"/><circle cx="56" cy="73" r="2"/><circle cx="68" cy="73" r="2"/></g>`,
  },
  'k-mud': {
    name: '머드',
    emoji: '🧖',
    svg: `<path d="M4 60c14-6 30-6 44 0s30 6 44 0v32H4z" fill="#8a6a4a" ${L}/><circle cx="48" cy="40" r="16" fill="#8a6a4a" ${L}/><circle cx="42" cy="38" r="3" fill="#fff"/><circle cx="54" cy="38" r="3" fill="#fff"/><circle cx="42" cy="38" r="1.4" fill="#2b2b33"/><circle cx="54" cy="38" r="1.4" fill="#2b2b33"/><path d="M42 47c4 3 8 3 12 0" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M28 62c-6-4-10-10-8-16M68 62c6-4 10-10 8-16" stroke="#8a6a4a" stroke-width="6" stroke-linecap="round"/><circle cx="20" cy="74" r="4" fill="#6b4a2a"/><circle cx="74" cy="78" r="5" fill="#6b4a2a"/><path d="M60 24c2-2 6-2 8 0" stroke="#3aa6d9" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  'k-tulip': {
    name: '튤립',
    emoji: '🌷',
    svg: `<path d="M4 76h88v16H4z" fill="#8cc152" ${L}/><g ${L}><path d="M24 76V44M48 76V36M72 76V44" fill="none"/><path d="M24 50c-8-12 6-26 10-12-4 2-6 8-10 12z" fill="#4caf50"/><path d="M48 46c8-12 18-4 12 6-4-2-8-4-12-6z" fill="#4caf50"/><path d="M14 30c0 10 4 16 10 16s10-6 10-16l-5 4-5-8-5 8z" fill="#ff5a7a"/><path d="M38 22c0 10 4 16 10 16s10-6 10-16l-5 4-5-8-5 8z" fill="#ffd25a"/><path d="M62 30c0 10 4 16 10 16s10-6 10-16l-5 4-5-8-5 8z" fill="#c05ad8"/></g>`,
  },
  'k-bamboo': {
    name: '대나무숲',
    emoji: '🎋',
    svg: `<path d="M4 4h88v88H4z" fill="#e3f2dc"/><g ${L}><path d="M20 92V4h10v88z" fill="#6cb34a"/><path d="M44 92V4h12v88z" fill="#5aa23e"/><path d="M70 92V4h10v88z" fill="#6cb34a"/></g><g stroke="#2b2b33" stroke-width="2"><path d="M20 26h10M20 54h10M20 80h10M44 18h12M44 46h12M44 74h12M70 30h10M70 60h10"/></g><g fill="#7cc36b" ${L}><path d="M30 26c8-4 14-2 16 2-6 2-12 2-16-2z"/><path d="M56 46c8-4 14-2 16 2-6 2-12 2-16-2z"/><path d="M70 60c-8-4-14-2-16 2 6 2 12 2 16-2z"/></g><path d="M24 10v12M48 8v6M74 12v14" stroke="#b5e08f" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  'k-tea': {
    name: '녹차밭',
    emoji: '🍵',
    svg: `<path d="M4 4h88v40H4z" fill="#dff1ff"/><path d="M4 40c20-14 40-18 88-6v58H4z" fill="#6cb34a" ${L}/><g stroke="#3f7a2c" stroke-width="3" stroke-linecap="round" fill="none"><path d="M4 54c24-10 52-12 88-4M4 66c24-10 52-12 88-4M4 78c24-10 52-12 88-4"/></g><path d="M60 40c0 10 6 16 14 16s14-6 14-16z" fill="#fff" ${L}/><path d="M64 44h20" stroke="#8cc152" stroke-width="4"/><path d="M68 32c-2-3 2-5 0-8M78 32c-2-3 2-5 0-8" stroke="#9aa3ad" stroke-width="2" stroke-linecap="round"/>`,
  },
  'k-lantern': {
    name: '유등',
    emoji: '🏮',
    svg: `<path d="M4 4h88v88H4z" fill="#1d2a5a"/><path d="M4 62h88v30H4z" fill="#203b7a"/><g ${L}><path d="M18 36c0-6 6-10 14-10s14 4 14 10v12c0 6-6 10-14 10s-14-4-14-10z" fill="#ff8a3a"/><path d="M52 30c0-6 6-10 14-10s14 4 14 10v14c0 6-6 10-14 10s-14-4-14-10z" fill="#ffd25a"/></g><path d="M24 34h16M24 44h16M58 30h16M58 42h16" stroke="#c8453a" stroke-width="1.6"/><path d="M14 70h24M52 74h28" stroke="#ffb36e" stroke-width="2.4" stroke-linecap="round" opacity=".9"/><circle cx="76" cy="12" r="1.2" fill="#fff"/><circle cx="14" cy="16" r="1" fill="#fff"/>`,
  },
  'k-squid': {
    name: '오징어',
    emoji: '🦑',
    svg: `<path d="M48 8l16 22c2 4 2 10 0 14v12H32V44c-2-4-2-10 0-14z" fill="#f2e6d6" ${L}/><path d="M34 24l-10 4 8 6M62 24l10 4-8 6" fill="#f2e6d6" ${L}/><circle cx="41" cy="50" r="3" fill="#2b2b33"/><circle cx="55" cy="50" r="3" fill="#2b2b33"/><g fill="none" stroke="#2b2b33" stroke-width="5" stroke-linecap="round"><path d="M34 56c-4 10-10 16-16 18M40 56c-2 12-4 22-8 28M48 56v30M56 56c2 12 4 22 8 28M62 56c4 10 10 16 16 18"/></g><g fill="none" stroke="#f2e6d6" stroke-width="2.6" stroke-linecap="round"><path d="M34 56c-4 10-10 16-16 18M40 56c-2 12-4 22-8 28M48 56v30M56 56c2 12 4 22 8 28M62 56c4 10 10 16 16 18"/></g><path d="M42 20c2-4 4-6 6-8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="44" cy="36" r="2" fill="#e8a08a"/><circle cx="54" cy="30" r="1.6" fill="#e8a08a"/>`,
  },
  'k-dokdo': {
    name: '독도',
    emoji: '🏝️',
    svg: `<path d="M4 4h88v60H4z" fill="#dff1ff"/><path d="M4 64c10-4 18 2 28-2s18-4 28 0 18 4 32 0v28H4z" fill="#2f6fb5" ${L}/><path d="M10 64l8-26 8-6 6 10 6 22z" fill="#7a8a6a" ${L}/><path d="M50 64l6-34 8-8 8 14 10 28z" fill="#8a9a7a" ${L}/><path d="M58 30l6-8 4 6" fill="#6cb34a" ${L}/><path d="M64 22V8" ${L}/><path d="M64 8h12v8H64z" fill="#fff" ${L}/><circle cx="70" cy="12" r="2.4" fill="#e2453a"/><path d="M30 20c3-2 6 0 8-2M36 26c3-2 6 0 8-2" ${L}/>`,
  },
  'k-books': {
    name: '책 마을',
    emoji: '📚',
    svg: `<path d="M10 84h76" ${L}/><g ${L}><rect x="14" y="40" width="12" height="44" fill="#2f6bff"/><rect x="26" y="30" width="12" height="54" fill="#ff6b4a"/><rect x="38" y="46" width="10" height="38" fill="#ffd25a"/><path d="M50 84l8-44 12 2-8 44z" fill="#12b5a5"/><rect x="70" y="36" width="12" height="48" fill="#9b5cff"/></g><path d="M16 48h8M28 38h8M40 54h6M72 44h8" stroke="#fff" stroke-width="2"/><path d="M16 76h8M28 76h8M72 76h8" stroke="#fff" stroke-width="2"/>`,
  },
  'k-dove': {
    name: '평화 비둘기',
    emoji: '🕊️',
    svg: `<path d="M20 56c10-2 18-8 22-18 4 10 12 14 24 14 8 0 14 4 18 10-8 0-14 2-20 6-12 8-30 8-44-12z" fill="#fff" ${L}/><path d="M42 38c6-10 18-16 30-14-6 4-10 10-12 18" fill="#eef3f7" ${L}/><circle cx="76" cy="54" r="1.8" fill="#2b2b33"/><path d="M84 60l6 2-6 2" fill="#f2b33d" ${L}/><path d="M86 64c-6 6-12 8-16 6" ${L}/><path d="M70 70c-4 2-6 6-4 10 4-2 6-6 4-10z" fill="#4caf50" ${L}/><path d="M14 86h68" stroke="#9aa3ad" stroke-width="2" stroke-dasharray="6 5"/>`,
  },
  'k-shrimp': {
    name: '새우',
    emoji: '🦐',
    svg: `<path d="M24 64c-6-20 6-40 26-42 14-2 26 8 26 22 0 10-8 16-16 16" fill="none" stroke="#2b2b33" stroke-width="18" stroke-linecap="round"/><path d="M24 64c-6-20 6-40 26-42 14-2 26 8 26 22 0 10-8 16-16 16" fill="none" stroke="#ff8a5b" stroke-width="13.6" stroke-linecap="round"/><path d="M34 30l4 8M46 24l2 9M58 24l-1 9M68 30l-4 7" stroke="#ffd0b8" stroke-width="2.2" stroke-linecap="round"/><path d="M24 66l-12 10 16 2z" fill="#ff8a5b" ${L}/><circle cx="62" cy="54" r="2.2" fill="#2b2b33"/><path d="M68 58c8 2 14 8 16 16M66 60c6 4 8 10 8 16" stroke="#2b2b33" stroke-width="1.4"/>`,
  },
  'k-tree': {
    name: '두물머리 나무',
    emoji: '🌳',
    svg: `<path d="M4 4h88v56H4z" fill="#fff1d6"/><path d="M4 60h88v32H4z" fill="#8ab6d6" ${L}/><path d="M8 70c10 2 20-2 30 0M50 78c12 2 22-2 34 0" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M48 62V38" stroke="#6b4a2a" stroke-width="6" stroke-linecap="round"/><path d="M20 38c-4-14 10-24 22-20 4-10 20-10 24 0 12-2 22 8 18 20 4 10-6 18-16 14-8 6-24 6-32 0-10 4-20-4-16-14z" fill="#4f8a43" ${L}/><path d="M30 30c4-4 10-6 16-4" stroke="#8cc152" stroke-width="3" stroke-linecap="round"/><path d="M4 60c14-4 30-4 44 0" ${L}/>`,
  },
  'k-ferris': {
    name: '놀이공원',
    emoji: '🎡',
    svg: `<circle cx="48" cy="42" r="30" fill="none" ${L}/><circle cx="48" cy="42" r="6" fill="#ffd25a" ${L}/><path d="M48 12v60M18 42h60M27 21l42 42M69 21L27 63" stroke="#2b2b33" stroke-width="1.4"/><g ${L}><rect x="43" y="8" width="10" height="9" rx="3" fill="#ff6b4a"/><rect x="74" y="37" width="10" height="9" rx="3" fill="#2f6bff"/><rect x="43" y="68" width="10" height="9" rx="3" fill="#12b5a5"/><rect x="12" y="37" width="10" height="9" rx="3" fill="#9b5cff"/><rect x="64" y="16" width="10" height="9" rx="3" fill="#ffd25a"/><rect x="22" y="60" width="10" height="9" rx="3" fill="#e5488a"/></g><path d="M36 90l12-48 12 48" ${L}/><path d="M28 90h40" ${L}/>`,
  },
  'k-panda': {
    name: '판다',
    emoji: '🐼',
    svg: `<circle cx="26" cy="26" r="10" fill="#2b2b33"/><circle cx="70" cy="26" r="10" fill="#2b2b33"/><ellipse cx="48" cy="48" rx="30" ry="27" fill="#fff" ${L}/><path d="M28 46c2-8 10-10 12-4s-4 12-8 12-6-4-4-8zM68 46c-2-8-10-10-12-4s4 12 8 12 6-4 4-8z" fill="#2b2b33"/><circle cx="36" cy="46" r="2.4" fill="#fff"/><circle cx="60" cy="46" r="2.4" fill="#fff"/><ellipse cx="48" cy="58" rx="5" ry="3.4" fill="#2b2b33"/><path d="M42 64c2 3 10 3 12 0" ${L}/><circle cx="26" cy="60" r="4" fill="#ffb3c6" opacity=".8"/><circle cx="70" cy="60" r="4" fill="#ffb3c6" opacity=".8"/><path d="M16 84c4-8 14-10 18-6 6-4 16-4 28 0 4-4 14-2 18 6z" fill="#7cc36b" ${L}/>`,
  },
  'k-makgeolli': {
    name: '막걸리',
    emoji: '🍶',
    svg: `<path d="M18 42h40l4 8v28c0 6-4 10-10 10H24c-6 0-10-4-10-10V50z" fill="#c8a06a" ${L}/><path d="M14 54h48" stroke="#8a6a3a" stroke-width="2"/><path d="M22 42c0-6 4-8 8-8h16c4 0 8 2 8 8" fill="#c8a06a" ${L}/><ellipse cx="38" cy="42" rx="18" ry="5" fill="#f6f0e2" ${L}/><path d="M62 60c4 0 8 2 8 6s-4 6-8 6" ${L}/><path d="M70 30c0-6 4-10 10-10s8 4 8 8-6 6-6 12" fill="none" ${L}/><circle cx="82" cy="46" r="2" fill="#2b2b33"/><path d="M22 66c2 6 6 10 12 12" stroke="#e8c896" stroke-width="2.4"/>`,
  },
  'k-stars': {
    name: '별 보기',
    emoji: '🌌',
    svg: `<path d="M4 4h88v88H4z" fill="#141c45"/><path d="M4 60c16-8 30-10 44-6s28 0 44-8v46H4z" fill="#26304f" ${L}/><path d="M56 56V40h12v16" fill="#e9eef5" ${L}/><path d="M54 40c0-8 6-12 8-12s8 4 8 12z" fill="#c4c9cf" ${L}/><path d="M62 34l14-10" stroke="#2b2b33" stroke-width="4" stroke-linecap="round"/><path d="M62 34l14-10" stroke="#c4c9cf" stroke-width="2" stroke-linecap="round"/><g fill="#fff3b0"><path d="M20 18l1.4 3 3 .4-2.2 2 .6 3-2.8-1.6-2.8 1.6.6-3-2.2-2 3-.4z"/><circle cx="40" cy="12" r="1.4"/><circle cx="30" cy="34" r="1"/><circle cx="82" cy="14" r="1.6"/><circle cx="50" cy="26" r="1"/><circle cx="12" cy="44" r="1"/></g><path d="M10 30c20-14 50-20 80-14" stroke="#9b8cff" stroke-width="6" opacity=".25" stroke-linecap="round"/>`,
  },
  'k-abalone': {
    name: '전복',
    emoji: '🐚',
    svg: `<path d="M14 54c0-18 16-32 36-32s34 12 34 28c0 18-16 30-36 30S14 70 14 54z" fill="#7a6a8a" ${L}/><path d="M22 54c0-12 12-24 28-24s26 8 26 20c0 14-12 22-28 22S22 66 22 54z" fill="#c8b8e0" ${L}/><path d="M30 52c4-8 12-12 20-12M40 60c6 2 14 0 20-6" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><g fill="#5a4a6a"><circle cx="76" cy="40" r="2"/><circle cx="80" cy="48" r="2"/><circle cx="80" cy="56" r="2"/></g><path d="M4 84c14-6 30-6 44 0s30 6 44 0" stroke="#3aa6d9" stroke-width="3" stroke-linecap="round"/>`,
  },
  'k-blossom': {
    name: '벚꽃',
    emoji: '🌸',
    svg: `<g ${L}><path d="M48 46c-8-10-8-24 0-28 8 4 8 18 0 28z" fill="#ffb3c6"/><path d="M48 46c4-12 16-20 24-14-2 8-14 14-24 14z" fill="#ffc6d4"/><path d="M48 46c12 2 22 12 18 20-8 2-16-8-18-20z" fill="#ffb3c6"/><path d="M48 46c0 12-8 22-16 20-2-8 6-18 16-20z" fill="#ffc6d4"/><path d="M48 46c-12-4-20-16-14-22 8 0 14 10 14 22z" fill="#ffb3c6"/></g><circle cx="48" cy="44" r="5" fill="#ffd25a" ${L}/><path d="M48 14l-2 6 4 0z" fill="#fff"/><g fill="#ffc6d4" ${L}><path d="M16 74c-4-4-2-10 4-8 2 4 0 8-4 8z"/><path d="M78 78c-2-6 4-8 6-4-2 4-4 6-6 4z"/><path d="M70 16c-4-2-2-8 2-6 2 4 0 6-2 6z"/></g>`,
  },
  'k-walnut': {
    name: '호두과자',
    emoji: '🌰',
    svg: `<path d="M10 60l10 24h56l10-24z" fill="#f6ead3" ${L}/><path d="M14 69h68" stroke="#c8423a" stroke-width="3"/><ellipse cx="48" cy="77" rx="7" ry="4.2" fill="#c8423a"/><g ${L}><path d="M28 62c-11 0-15-10-12-18 2-7 8-11 14-11 8 0 14 6 14 15 0 8-6 14-16 14z" fill="#c9844a"/><path d="M68 62c-11 0-15-10-12-18 2-7 8-11 14-11 8 0 14 6 14 15 0 8-6 14-16 14z" fill="#c9844a"/><path d="M48 58c-12 0-17-11-13-20 3-8 9-12 15-12 9 0 15 7 15 16 0 9-6 16-17 16z" fill="#d6935a"/></g><g fill="none" stroke="#8a5328" stroke-width="1.6" stroke-linecap="round"><path d="M50 27c-3 9 3 15-1 30"/><path d="M42 34c2 3-1 5 1 8M57 33c-2 4 2 6 0 10M30 34c-2 8 2 13-1 27M70 34c-2 8 2 13-1 27"/></g><g stroke="#f7d3a8" stroke-width="2.2" stroke-linecap="round"><path d="M41 32c2-2 4-3 6-3"/><path d="M21 41c1-2 3-4 5-4"/><path d="M61 41c1-2 3-4 5-4"/></g>`,
  },
  'k-hotspring': {
    name: '온천',
    emoji: '♨️',
    svg: `<path d="M12 60c0-6 6-10 12-10h48c6 0 12 4 12 10v10c0 10-8 16-18 16H30c-10 0-18-6-18-16z" fill="#8a9aa8" ${L}/><ellipse cx="48" cy="58" rx="30" ry="7" fill="#7fd0e6" ${L}/><g stroke="#ff7a5a" stroke-width="3" stroke-linecap="round" fill="none"><path d="M34 44c-4-5 4-8 0-13s4-8 0-12"/><path d="M48 42c-4-5 4-8 0-13s4-8 0-12"/><path d="M62 44c-4-5 4-8 0-13s4-8 0-12"/></g><path d="M28 70c6 4 14 6 20 6" stroke="#c4cdd6" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  'k-independence': {
    name: '독립기념관',
    emoji: '🏛️',
    svg: `<path d="M8 84h80" ${L}/><path d="M16 84V60h64v24" fill="#e9eef5" ${L}/><path d="M24 84V64M36 84V64M48 84V64M60 84V64M72 84V64" stroke="#2b2b33" stroke-width="2"/><path d="M10 60c10-8 24-20 38-26 14 6 28 18 38 26z" fill="#4a4f5a" ${L}/><path d="M48 34V12" ${L}/><path d="M48 12h22v14H48z" fill="#fff" ${L}/><circle cx="59" cy="19" r="4" fill="#e2453a"/><path d="M59 15a4 4 0 0 1 0 8a2 2 0 0 1 0-4a2 2 0 0 0 0-4z" fill="#2f5fa8"/>`,
  },
  'k-mountain': {
    name: '설악산',
    emoji: '⛰️',
    svg: `<path d="M4 4h88v88H4z" fill="#e6f2ff"/><path d="M4 84l22-44 10 12 16-34 16 30 10-10 14 46z" fill="#8a9aa8" ${L}/><path d="M46 28l6-10 6 12-6-4z" fill="#fff" ${L}/><path d="M22 48l4-8 6 8-4-2z" fill="#fff"/><path d="M4 84c14-10 26-14 44-12s30 6 44 0v8H4z" fill="#d86a3a" ${L}/><path d="M12 80l4-8 4 8M70 80l4-8 4 8" fill="#c8453a" ${L}/>`,
  },
};
