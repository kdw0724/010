'use strict';
/* dict.js — 초압축 코드 사전 · 자동 해독(Decode) · 스마트 필터링 · 자동 청소(GC)
   세계 DB 행 형식 (데이터 AI가 기록, ':' 구분)
   L:ID:장소명:지형:분위기:시간날씨
   P:ID:사건명:유형:상태:결과:일차:관련인물(a+b):원인사건ID
   N:ID:이름:생존:MBTI:에니어-T:ENV:관계:호감:감정:목표
   F:ID:세력명:성향:평판:태도
   FR:세력A:세력B:관계:수치          세력 간 관계
   NR:인물A:인물B:관계:호감           인물 간 관계(주인공 제외)
   NC:인물ID:일차:항목:이전>이후:원인   인물 변화 이력(누적)
   FS:ID:복선내용:PLANT/HINT/REVEAL:관련ID   복선
   SC:ID:비밀내용:아는자(a+b)          비밀
   TM:일차:시간대                      세계 시계
   PG:단계1~5:진척%:다음목표            AI 전체 플롯 진행
   SS:현재 장면 요약                    매 턴 갱신
   ME:항목:값                           주인공 칭호·평판·약점 등 */
const DICT = (() => {
  const BASE = {
    TER01: '평지/도시', TER02: '신전/실내', TER03: '지하/밀실', TER04: '숲/야외', TER05: '산악/험지',
    ATM01: '평온', ATM02: '긴장', ATM03: '신비', ATM04: '공포',
    DAWN: '새벽', DY: '낮', DUSK: '해질녘', NT: '밤', CL: '맑음', RN: '비', SN: '눈', FG: '안개',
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
    ALY: '동맹', WAR: '전쟁', TRD: '교역', VAS: '종속', RIV: '경쟁', NEU: '중립', HID: '비밀 협력', TRC: '휴전',
    EMO01: '평온', EMO02: '기쁨', EMO03: '분노', EMO04: '슬픔', EMO05: '공포', EMO06: '불신', EMO07: '호기심', EMO08: '애정', EMO09: '질투', EMO10: '절망',
    PLANT: '심음', HINT: '암시 중', REVEAL: '회수됨',
    BLD: '출혈', PSN: '중독', STN: '기절', FRC: '골절', FEAR: '공포', CNF: '혼란', BRN: '화상'
  };
  const LABEL = { L: '장소', P: '사건', N: '인물', F: '세력', FR: '세력관계', NR: '인물관계', NC: '인물변화', FS: '복선', SC: '비밀', TM: '시간', PG: '플롯진행', SS: '현재장면', ME: '주인공' };
  const ORDER = ['TM', 'PG', 'SS', 'ME', 'L', 'F', 'FR', 'N', 'NR', 'NC', 'P', 'FS', 'SC'];
  const get = c => (G.dict && G.dict[c]) || BASE[c] || c;
  const dw = c => String(c || '').split('_').map(get).join(' ');
  const nm = (k, id) => G.db.find(r => r[0] === k && r[1] === id)?.[2] || (id === 'me' ? '주인공' : id);
  const ppl = s => String(s || '').split('+').filter(Boolean).map(id => nm('N', id)).join('·');

  // 행 식별 키: 대부분 ID, 관계는 쌍, 이력(NC)은 누적, 단일 항목은 타입만
  const key = r => ({ FR: r[1] + '|' + r[2], NR: r[1] + '|' + r[2], NC: r.join(':'), TM: '', PG: '', SS: '', ME: r[1] }[r[0]] ?? r[1]);

  function decode(r) {
    const [k, a, b, ...x] = r;
    switch (k) {
      case 'L': return `장소 ${b}: ${get(x[0])}, ${get(x[1])}, ${dw(x[2])}`;
      case 'P': return `사건 ${b}: ${get(x[0])} · ${get(x[1])}${x[2] ? ' → ' + get(x[2]) : ''}${x[3] ? ` (${x[3]}일차)` : ''}${x[4] ? ' 관련 ' + ppl(x[4]) : ''}${x[5] ? ' ← 원인 ' + nm('P', x[5]) : ''}`;
      case 'F': return `세력 ${b}: ${get(x[0])}, 평판 ${x[1] ?? 0}, ${get(x[2])}`;
      case 'N': {
        const [alive, mbti, ennea = '', env, rel, aff, emo, goal] = x, [en, tr] = ennea.split('-');
        return `인물 ${b}(${alive === '0' ? '사망' : '생존'}): ${mbti || '?'} / 에니어${en || '?'}${tr ? ', ' + get(tr) : ''} / ${get(env)} / 주인공과 ${get(rel)}${aff ? ' 호감 ' + aff : ''}${emo ? ' / ' + get(emo) : ''}${goal ? ' / 목표: ' + goal : ''}`;
      }
      case 'FR': return `세력관계 ${nm('F', a)}↔${nm('F', b)}: ${get(x[0])}${x[1] ? ' ' + x[1] : ''}`;
      case 'NR': return `인물관계 ${nm('N', a)}→${nm('N', b)}: ${get(x[0])}${x[1] ? ' 호감 ' + x[1] : ''}`;
      case 'NC': return `${nm('N', a)} 변화(${b}일차): ${x[0] || ''} ${x[1] || ''}${x[2] ? ' ← ' + nm('P', x[2]) : ''}`;
      case 'FS': return `복선 ${b} [${get(x[0])}]${x[1] ? ' 관련 ' + x[1] : ''}`;
      case 'SC': return `비밀 ${b}${x[0] ? ' — 아는 자: ' + ppl(x[0]) : ''}`;
      case 'TM': return `시간: ${a}일차 ${dw(b)}`;
      case 'PG': return `플롯 진행: ${a}/5단계 ${b || 0}%${x[0] ? ' · 다음 목표: ' + x.join(':') : ''}`;
      case 'SS': return `현재 장면: ${r.slice(1).join(':')}`;
      case 'ME': return `주인공 ${a}: ${r.slice(2).join(':')}`;
    }
    return r.join(':');
  }

  // 지금 장면에 필요한 것만: 현재 장소 · 언급/관계 인물 · 연관 세력 · 진행 중 사건 · 미회수 복선 · 비밀 · 시계/진행/요약
  function filter() {
    const recent = G.log.slice(-25).join(' ');
    const seen = r => r[2] && recent.includes(r[2]);
    const locs = G.db.filter(r => r[0] === 'L'), curL = locs.find(r => r[1] === G.curLoc) || locs[locs.length - 1];
    const who = new Set(G.db.filter(r => r[0] === 'N' && (seen(r) || (G.scene || []).some(o => o.label === r[2]) || (r[3] !== '0' && !['R00', 'R01', ''].includes(r[7] || '')))).map(r => r[1]));
    const facs = new Set(G.db.filter(r => r[0] === 'F' && (r[5] !== 'ATT_NEU' || seen(r))).map(r => r[1]));
    const ncCount = {};
    const rows = G.db.filter(r => {
      switch (r[0]) {
        case 'TM': case 'PG': case 'SS': case 'ME': case 'SC': return true;
        case 'L': return r === curL;
        case 'P': return ['ST_ACT', 'ST_PEN'].includes(r[4]) || seen(r);
        case 'N': return who.has(r[1]);
        case 'F': return facs.has(r[1]);
        case 'FR': return facs.has(r[1]) || facs.has(r[2]);
        case 'NR': return who.has(r[1]) && who.has(r[2]);
        case 'FS': return r[3] !== 'REVEAL';
        default: return false;
      }
    });
    // 인물 변화 이력은 등장 인물당 최근 2건만
    const nc = G.db.filter(r => r[0] === 'NC' && who.has(r[1])).reverse().filter(r => (ncCount[r[1]] = (ncCount[r[1]] || 0) + 1) <= 2).reverse();
    return [...rows, ...nc].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  }

  function context() {
    const rows = filter();
    return rows.length ? rows.map(r => '- ' + decode(r)).join('\n') : '- (기록 없음)';
  }

  // 종료 사건 · 비중 없는 사망 단역 · 회수된 복선 · 오래된 인물 변화 이력 → 연대기로 병합 후 활성 DB에서 삭제
  function gc() {
    const recent = G.log.slice(-30).join(' ');
    const out = [], ncKeep = {};
    [...G.db].reverse().forEach(r => { if (r[0] === 'NC') ncKeep[r[1]] = (ncKeep[r[1]] || 0) + 1, r._n = ncKeep[r[1]]; });
    G.db = G.db.filter(r => {
      const done = (r[0] === 'P' && ['ST_CMP', 'ST_IGN'].includes(r[4]) && !recent.includes(r[2]))
        || (r[0] === 'N' && r[3] === '0' && ['R00', 'R01', ''].includes(r[7] || '') && !recent.includes(r[2]))
        || (r[0] === 'FS' && r[3] === 'REVEAL')
        || (r[0] === 'NC' && r._n > 3);
      delete r._n;
      if (done) out.push(decode(r));
      return !done;
    });
    if (out.length) G.chronicle = ((G.chronicle ? G.chronicle + ' / ' : '') + out.join(' / ')).slice(-2500);
    return out.length;
  }

  return { BASE, LABEL, ORDER, get, key, decode, filter, context, gc };
})();
