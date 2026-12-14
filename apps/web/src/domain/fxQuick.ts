/**
 * 환율 계산기 [+금액] 버튼 (2026-12-14 사용자 요청: 누르면 더하기, 통화 가치에 맞게 4개).
 * 가장 작은 칸이 대략 300원어치가 되는 10의 거듭제곱에서 시작해 10배씩 4개.
 * 예) 대만 달러(약 40원) 10·100·1,000·10,000 / 미국 달러 1·10·100·1,000 / 엔(약 9원) 100…100,000 / 원화 1,000…1,000,000
 * krwPerUnit = 그 통화 1단위가 몇 원인지 (원화면 1)
 */
export function quickSteps(krwPerUnit: number | undefined): number[] {
  const per = krwPerUnit && krwPerUnit > 0 ? krwPerUnit : 1;
  const exp = Math.max(0, Math.ceil(Math.log10(300 / per) - 1e-9));
  const base = 10 ** exp;
  return [base, base * 10, base * 100, base * 1000];
}

/** 지금 입력에 더한 값 (소수 자리는 통화 자리 수까지, 12자 넘으면 그대로) */
export function addAmount(input: string, step: number, digits: number): string {
  const next = (Number(input || '0') + step).toFixed(digits);
  const clean = digits > 0 ? next.replace(/\.?0+$/, '') : next;
  return clean.length > 12 ? input : clean;
}
