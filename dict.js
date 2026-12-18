'use strict';
/* dict.js — 초압축 코드 사전 · 자동 해독(Decode) · 스마트 필터링 · 자동 청소(GC)
   L:ID:장소명:지형:분위기:시간날씨 / P:ID:사건명:유형:상태:결과 / N:ID:이름:생존:MBTI:에니어-T:ENV:R / F:ID:세력명:성향:평판:태도 */
const DICT = (() => {
  const BASE = {
    TER01: '평지/도시', TER02: '신전/실내', TER03: '지하/밀실', TER04: '숲/야외', TER05: '산악/험지',
    ATM01: '평온', ATM02: '긴장', ATM03: '신비', ATM04: '공포',
    DY: '낮', NT: '밤', CL: '맑음', RN: '비',
    EVT01: '만남', EVT02: '대화/협상', EVT03: '전투', EVT04: '추격', EVT05: '탈출', EVT06: '조사', EVT07: '함정', EVT08: '배신', EVT09: '구출', EVT10: '의식/각성',
    ST_PEN: '대기', ST_ACT: '진행 중', ST_CMP: '완료', ST_IGN: '무시됨', ST_ALT: '변형됨',
    RES_VIC: '승리', RES_DEF: '패배', RES_KIL: '살해', RES_SAV: '구출',
    T00: '트라우마 없음', T01: '버림받음', T02: '배신당함', T03: '가족 상실', T04: '전쟁 경험', T05: '학대', T06: '실패 강박', T07: '고립', T08: '빈곤', T09: '추방', T10: '죄책감',
    T11: '신체 결손', T12: '납치', T13: '목격 트라우마', T14: '열등감', T15: '사랑 상실', T16: '신앙 붕괴', T17: '기억 상실', T18: '정체성 혼란', T19: '공포증', T20: '죽음 직면',
    ENV01: '귀족가', ENV02: '서민 도시', ENV03: '신전/교단', ENV04: '군대/기사단', ENV05: '빈민가', ENV06: '시골 농가', ENV07: '상인 가문', ENV08: '마탑/학계',
    ENV09: '범죄 조직', ENV10: '유랑민', ENV11: '왕실', ENV12: '이민족', ENV13: '고아원', ENV14: '현대 도시', ENV15: '폐쇄 시설',
    R00: '무관', R01: '초면', R02: '보호자', R03: '라이벌', R04: '동료', R05: '친구', R06: '연인', R07: '가족', R08: '스승', R09: '제자',
    R10: '고용주', R11: '부하', R12: '채무', R13: '원수', R14: '경계', R15: '숭배',
    FAC01: '질서/선', FAC02: '중립', FAC03: '혼돈', FAC04: '범죄/암흑', FAC05: '광신',
    ATT_NEU: '중립', ATT_ALY: '우호', ATT_WNT: '적대(수배)',
    BLD: '출혈', PSN: '중독', STN: '기절', FRC: '골절', FEAR: '공포', CNF: '혼란', BRN: '화상'
  };
  const get = c => (G.dict && G.dict[c]) || BASE[c] || c;
  const dw = c => String(c || '').split('_').map(get).join(' ');

  function decode(r) {
    const [k, id, name, ...x] = r;
    if (k === 'L') return `장소 ${name}: ${get(x[0])}, 분위기 ${get(x[1])}, ${dw(x[2])}`;
    if (k === 'P') return `사건 ${name}: ${get(x[0])} · ${get(x[1])}${x[2] ? ' · 결과 ' + get(x[2]) : ''}`;
    if (k === 'F') return `세력 ${name}: ${get(x[0])}, 평판 ${x[1] ?? 0}, ${get(x[2])}`;
    if (k === 'N') {
      const [alive, mbti, ennea = '', env, rel] = x, [en, tr] = ennea.split('-');
      return `인물 ${name}(${alive === '0' ? '사망' : '생존'}): 선천 ${mbti || '?'} / 후천 에니어${en || '?'}${tr ? ', ' + get(tr) : ''} / 환경 ${get(env)} / 관계 ${get(rel)}`;
    }
    return r.join(':');
  }

  // 현재 장소 · 언급된 인물 · 연관 세력 · 활성 사건만 추출
  function filter() {
    const recent = G.log.slice(-25).join(' ');
    const seen = r => r[2] && recent.includes(r[2]);
    const locs = G.db.filter(r => r[0] === 'L'), curL = locs[locs.length - 1];
    return G.db.filter(r => {
      if (r[0] === 'L') return r === curL;
      if (r[0] === 'P') return ['ST_ACT', 'ST_PEN'].includes(r[4]) || seen(r);
      if (r[0] === 'N') return r[3] !== '0' ? (seen(r) || !['R00', ''].includes(r[7] || '')) : seen(r);
      if (r[0] === 'F') return r[5] !== 'ATT_NEU' || seen(r);
      return false;
    });
  }

  function context() {
    const rows = filter();
    return rows.length ? rows.map(r => `- ${decode(r)}  [${r.join(':')}]`).join('\n') : '- (기록 없음)';
  }

  // 종료된 사건·비중 없는 사망 단역 → 연대기로 병합 후 활성 DB에서 삭제
  function gc() {
    const recent = G.log.slice(-30).join(' ');
    const out = [];
    G.db = G.db.filter(r => {
      const done = (r[0] === 'P' && ['ST_CMP', 'ST_IGN'].includes(r[4])) || (r[0] === 'N' && r[3] === '0' && ['R00', 'R01', ''].includes(r[7] || ''));
      if (done && !recent.includes(r[2])) { out.push(decode(r)); return false; }
      return true;
    });
    if (out.length) {
      G.chronicle = ((G.chronicle ? G.chronicle + ' / ' : '') + out.join(' / ')).slice(-1500);
    }
    return out.length;
  }

  return { BASE, get, decode, filter, context, gc };
})();
