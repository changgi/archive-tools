// 연호·간지 ↔ 서기 변환 — 데이터셋의 연호 표기(ERAS)와 한자 수사(hanValue)만으로 계산한다.
//
//  康熙四十四年 → 康熙(1662 시작) 44년 → 1705년 · 간지 乙酉(을유)
//  1705 → 康熙 44년 · 乙酉年 · (앞뒤로 유효한 다른 연호도 함께)
//
// 규칙: 연호 원년 = eraStart + 1년이므로 `서기 = 시작 + 연수 − 1`.
// 간지는 60갑자(서기 4년 = 甲子)로만 계산한다 — 음력·윤월 보정은 하지 않는다(날짜 계산기가 아니다).
// 같은 입력 → 같은 출력.
import { ERAS, eraStart, hanValue } from '../../lib/lacuna.js';

const STEMS_H = '甲乙丙丁戊己庚辛壬癸';
const BRANCH_H = '子丑寅卯辰巳午未申酉戌亥';
const STEMS_K = '갑을병정무기경신임계';
const BRANCH_K = '자축인묘진사오미신유술해';

export const GANZHI_BASE = 4; // 서기 4년 = 甲子

// 60갑자 인덱스(0 = 甲子)
export function ganzhiIndex(year) {
  return (((Number(year) - GANZHI_BASE) % 60) + 60) % 60;
}

export function ganzhi(year) {
  const i = ganzhiIndex(year);
  return {
    index: i,
    han: `${STEMS_H[i % 10]}${BRANCH_H[i % 12]}`,
    ko: `${STEMS_K[i % 10]}${BRANCH_K[i % 12]}`,
    year: Number(year),
  };
}

export function ganzhiYears(han, { near = null, span = 60 } = {}) {
  const s = String(han || '').trim();
  const stem = STEMS_H.indexOf(s[0]);
  const branch = BRANCH_H.indexOf(s[1]);
  if (stem < 0 || branch < 0) return [];
  const out = [];
  const base = near == null ? 1800 : Number(near);
  for (let y = base - span; y <= base + span; y += 1) {
    const i = ganzhiIndex(y);
    if (i % 10 === stem && i % 12 === branch) out.push(y);
  }
  return out;
}

// '康熙四十四年' · '康熙 44년' · '광무 3년'
export function eraToYear(raw) {
  const s = String(raw == null ? '' : raw).normalize('NFKC').replace(/\s+/g, '');
  if (!s) return null;
  const era = ERAS.map(([name, start]) => ({ name, start })).find((e) => s.startsWith(e.name));
  if (!era) return null;
  const rest = s.slice(era.name.length).replace(/[年년]$/, '');
  if (!rest) return null;
  const n = /^\d+$/.test(rest) ? Number(rest) : hanValue(rest);
  if (!Number.isInteger(n) || n < 1) return null;
  return { era: era.name, eraStart: era.start, eraYear: n, year: era.start + n - 1, source: s };
}

// 한 해에 유효한 연호 표기 — 시작 연도가 해보다 앞선 것 가운데 가장 늦게 시작한 연호를 대표로.
export function yearToEra(year, { limit = 3 } = {}) {
  const y = Number(year);
  if (!Number.isInteger(y)) return [];
  const rows = ERAS.map(([name, start]) => ({ name, start, eraYear: y - start + 1 }))
    .filter((e) => e.eraYear >= 1 && e.eraYear <= 60)
    .sort((a, b) => b.start - a.start);
  return rows.slice(0, limit);
}

// 입력 하나로 변환 — 자동 판별(연호 / 간지 / 서기).
export function convert(input, { near = null } = {}) {
  const raw = String(input == null ? '' : input).normalize('NFKC').trim();
  if (!raw) return { ok: false, reason: '값이 비었습니다' };
  const digits = raw.replace(/[^\d]/g, '');
  if (/^\d{4}$/.test(digits) && !/年|년/.test(raw)) {
    const y = Number(digits);
    return { ok: true, kind: '서기', year: y, ganzhi: ganzhi(y), eras: yearToEra(y) };
  }
  const e = eraToYear(raw);
  if (e) return { ok: true, kind: '연호', ...e, ganzhi: ganzhi(e.year), eras: yearToEra(e.year) };
  const g = String(raw).replace(/\s|[年년]/g, '').slice(0, 2);
  const years = ganzhiYears(g, { near: near || 1800 });
  if (years.length) return { ok: true, kind: '간지', ganzhiHan: g, years, near: near || 1800 };
  return { ok: false, reason: `연호·간지·서기 어느 표기로도 읽지 못했습니다('${raw.slice(0, 20)}')` };
}

export function convertText(input, { near = null, dataYears = [] } = {}) {
  const r = convert(input, { near });
  if (!r.ok) return `era_calendar_convert — ${r.reason}\n- 지원: 연호(康熙四十四年·광무 3년) · 간지(乙酉) · 서기(1705)`;
  const rows = [`era_calendar_convert — ${String(input).slice(0, 40)}`];
  if (r.kind === '서기' || r.kind === '연호') {
    rows.push(`- 서기 ${r.year}년 · 간지 ${r.ganzhi.han}(${r.ganzhi.ko}) · 육십갑자 ${r.ganzhi.index + 1}번째`);
    if (r.kind === '연호') rows.push(`- 연호: ${r.era}(시작 ${r.eraStart}) ${r.eraYear}년 → ${r.eraStart} + ${r.eraYear} − 1 = ${r.year}`);
    rows.push(`- 같은 해 표기: ${r.eras.map((e) => `${e.name} ${e.eraYear}년`).join(' · ') || '없음(연호 범위 밖)'}`);
    const hits = dataYears.filter((y) => y === r.year).length;
    if (dataYears.length) rows.push(`- 데이터셋 대조: ${r.year}년 문서 ${hits}건`);
    rows.push('- 주의: 음력·윤월은 보정하지 않습니다(연 단위 변환).');
    return rows.join('\n');
  }
  rows.push(`- 간지 ${r.ganzhiHan} — ${r.near}년 앞뒤 60년 안에서 ${r.years.length}개 해: ${r.years.slice(0, 6).join(', ')}`);
  rows.push('- 좁히려면 near(기준 연도)를 주세요 — 예: near=1700 → 1705.');
  return rows.join('\n');
}
