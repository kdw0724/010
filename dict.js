'use strict';
/* dict.js — 초압축 코드 사전 · 자동 해독(Decode) · 스마트 필터링 · 자동 청소(GC)
   세계 DB 행 형식 (데이터 AI가 기록, ':' 구분)
   L:ID:장소명:지형:분위기:시간날씨
   P:ID:사건명:유형:상태:결과:일차:관련인물(a+b):원인사건ID
   N:ID:이름:생존:MBTI:에니어-T:ENV:관계:호감:감정:목표:비중(A주연·B조연·C단역):성향AL_xx
   F:ID:세력명:성향:평판:태도
   FR:세력A:세력B:관계:수치          세력 간 관계
   NR:인물A:인물B:관계:호감           인물 간 관계(주인공 제외)
   NC:인물ID:일차:항목:이전>이후:원인   인물 변화 이력(누적)
   FS:ID:복선내용:PLANT/HINT/REVEAL:관련ID   복선
   SC:ID:비밀내용:아는자(a+b)          비밀
   TM:일차:시간대                      세계 시계
   PG:단계1~5:진척%:다음목표            AI 전체 플롯 진행
   SS:현재 장면 요약                    매 턴 갱신
   ME:항목:값                           주인공 칭호·평판·약점 등
   VL:인물ID:가치순위(V03>V02>V01):신념·말버릇   인물의 판단 기준(바뀌면 덮어쓰고 NC로 이력)
   Q:인물ID:일차:대사 원문:의미           코드로 못 담는 결정적 대사(약속·고백·협박·유언)
   MO:K1:한 줄 서술:관련ID(a+b):중요도1~3  코드로 못 담는 장면 기억 */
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
    V01: '생존', V02: '가족', V03: '명예', V04: '사랑', V05: '돈', V06: '권력', V07: '자유', V08: '신앙', V09: '복수', V10: '지식', V11: '의리', V12: '정의', V13: '쾌락', V14: '안정',
    AL_LG: '질서 선', AL_NG: '중립 선', AL_CG: '혼돈 선', AL_LN: '질서 중립', AL_TN: '완전 중립', AL_CN: '혼돈 중립', AL_LE: '질서 악', AL_NE: '중립 악', AL_CE: '혼돈 악',
    BLD: '출혈', PSN: '중독', STN: '기절', FRC: '골절', FEAR: '공포', CNF: '혼란', BRN: '화상'
  };
  const LABEL = { L: '장소', P: '사건', N: '인물', F: '세력', FR: '세력관계', NR: '인물관계', NC: '인물변화', FS: '복선', SC: '비밀', PL: '예정서사', TM: '시간', PG: '플롯진행', SS: '현재장면', ME: '주인공', VL: '가치관', Q: '핵심대사', MO: '기억' };
  const ORDER = ['TM', 'PG', 'SS', 'ME', 'L', 'F', 'FR', 'N', 'VL', 'NR', 'NC', 'Q', 'P', 'MO', 'PL', 'FS', 'SC'];
  const get = c => (G.dict && G.dict[c]) || BASE[c] || c;
  const dw = c => String(c || '').split('_').map(get).join(' ');
  const nm = (k, id) => G.db.find(r => r[0] === k && r[1] === id)?.[2] || (id === 'me' ? '주인공' : id);
  const ppl = s => String(s || '').split('+').filter(Boolean).map(id => nm('N', id)).join('·');

  // 행 식별 키: 대부분 ID, 관계는 쌍, 이력(NC)은 누적, 단일 항목은 타입만
  const key = r => ({ FR: r[1] + '|' + r[2], NR: r[1] + '|' + r[2], NC: r.join(':'), TM: '', PG: '', SS: '', ME: r[1], VL: r[1], Q: r[1] + '|' + r[3] }[r[0]] ?? r[1]);

  function decode(r) {
    const [k, a, b, ...x] = r;
    switch (k) {
      case 'L': return `장소 ${b}: ${get(x[0])}, ${get(x[1])}, ${dw(x[2])}`;
      case 'P': return `사건 ${b}: ${get(x[0])} · ${get(x[1])}${x[2] ? ' → ' + get(x[2]) : ''}${x[3] ? ` (${x[3]}일차)` : ''}${x[4] ? ' 관련 ' + ppl(x[4]) : ''}${x[5] ? ' ← 원인 ' + nm('P', x[5]) : ''}`;
      case 'F': return `세력 ${b}: ${get(x[0])}, 평판 ${x[1] ?? 0}, ${get(x[2])}`;
      case 'N': {
        const [alive, mbti, ennea = '', env, rel, aff, emo, goal] = x, [en, tr] = ennea.split('-');
        const tier = { A: '주연', B: '조연', C: '단역' }[x[8]] || '', now = +((G.db.find(q => q[0] === 'TM') || [])[1] || 0), met = (G.met || {})[a], gap = met && now - met >= 2 ? ` / 마지막 만남 ${now - met}일 전` : '';
        if (x[8] === 'C') return `단역 ${b}(${alive === '0' ? '사망' : '생존'}): 주인공과 ${get(rel)}${emo ? ' / ' + get(emo) : ''}${goal ? ' / ' + goal : ''}${gap}`;
        return `${tier ? tier + ' ' : '인물 '}${b}(${alive === '0' ? '사망' : '생존'}): ${x[9] ? get(x[9]) + ' / ' : ''}${mbti || '?'} / 에니어${en || '?'}${tr ? ', ' + get(tr) : ''} / ${get(env)} / 주인공과 ${get(rel)}${aff ? ' 호감 ' + aff : ''}${emo ? ' / ' + get(emo) : ''}${goal ? ' / 목표: ' + goal : ''}${gap}`;
      }
      case 'FR': return `세력관계 ${nm('F', a)}↔${nm('F', b)}: ${get(x[0])}${x[1] ? ' ' + x[1] : ''}`;
      case 'NR': return `인물관계 ${nm('N', a)}→${nm('N', b)}: ${get(x[0])}${x[1] ? ' 호감 ' + x[1] : ''}`;
      case 'NC': return `${nm('N', a)} 변화(${b}일차): ${x[0] || ''} ${x[1] || ''}${x[2] ? ' ← ' + nm('P', x[2]) : ''}`;
      case 'FS': return `복선 ${b} [${get(x[0])}]${x[1] ? ' 관련 ' + x[1] : ''}`;
      case 'SC': return `비밀 ${b}${x[0] ? ' — 아는 자: ' + ppl(x[0]) : ''}`;
      case 'PL': return x[2] === 'BROKEN'
        ? `[무산된 예정 서사] ${b} — 주인공의 행동으로 성립 불가(조건: ${depName(x[0])}). 영향받는 ${ppl(x[1]) || '주변 인물'}에게 그 여파를 자연스럽게 드러낼 것`
        : `예정 서사 ${b} [${{ WAIT: '대기', ALT: '대체됨', DONE: '실현' }[x[2]] || x[2] || '대기'}]${x[0] ? ' · 조건 ' + depName(x[0]) : ''}${x[1] ? ' · 영향 ' + ppl(x[1]) : ''}${+x[3] ? ` · ${x[3]}일차에 벌어짐(남은 ${Math.max(0, x[3] - today())}일 — 임박하면 소문·징조로 암시)` : ''}`;
      case 'TM': return `시간: ${a}일차 ${dw(b)}`;
      case 'PG': return `플롯 진행: ${a}/5단계 ${b || 0}%${x[0] ? ' · 다음 목표: ' + x.join(':') : ''}`;
      case 'SS': return `현재 장면: ${r.slice(1).join(':')}`;
      case 'ME': return `주인공 ${a}: ${r.slice(2).join(':')}`;
      case 'VL': return `${nm('N', a)} 판단 기준: ${String(b || '').split('>').map(get).join(' > ')}${x[0] ? ' / 신념: ' + x.join(':') : ''}`;
      case 'Q': return `${nm('N', a)}의 말(${b}일차): "${x[0] || ''}"${x[1] ? ' — ' + x.slice(1).join(':') : ''}`;
      case 'MO': return `기억${x[2] === '3' ? '(중대)' : ''}: ${b}${x[0] ? ' — ' + depName(x[0]) : ''}`;
    }
    return r.join(':');
  }

  // 지금 장면에 필요한 것만: 현재 장소 · 언급/관계 인물 · 연관 세력 · 진행 중 사건 · 미회수 복선 · 비밀 · 시계/진행/요약
  function filter() {
    const recent = G.log.slice(-25).join(' ');
    const seen = r => r[2] && recent.includes(r[2]);
    const locs = G.db.filter(r => r[0] === 'L'), curL = locs.find(r => r[1] === G.curLoc) || locs[locs.length - 1];
    const who = new Set(G.db.filter(r => r[0] === 'N' && (seen(r) || (G.scene || []).some(o => o.label === r[2]) || (r[3] !== '0' && r[11] !== 'C' && (r[11] === 'A' || !['R00', 'R01', ''].includes(r[7] || ''))))).map(r => r[1]));
    const facs = new Set(G.db.filter(r => r[0] === 'F' && (r[5] !== 'ATT_NEU' || seen(r))).map(r => r[1]));
    const ncCount = {};
    const rows = G.db.filter(r => {
      switch (r[0]) {
        case 'TM': case 'PG': case 'SS': case 'ME': case 'SC': return true;
        case 'L': return r === curL;
        case 'P': return ['ST_ACT', 'ST_PEN'].includes(r[4]) || seen(r);
        case 'N': case 'VL': return who.has(r[1]);
        case 'F': return facs.has(r[1]);
        case 'FR': return facs.has(r[1]) || facs.has(r[2]);
        case 'NR': return who.has(r[1]) && who.has(r[2]);
        case 'FS': return r[3] !== 'REVEAL';
        case 'PL': return ['WAIT', 'BROKEN', ''].includes(r[5] || '');
        default: return false;
      }
    });
    // 과거 변화 이력은 저장만: 현재 상태는 N·VL 행에 이미 반영됨. 막 바뀐(최근 1일 내) 변화 1건만 '왜 이런지' 설명용으로
    const today = +((G.db.find(r => r[0] === 'TM') || [])[1] || 0);
    const nc = G.db.filter(r => r[0] === 'NC' && who.has(r[1]) && +r[2] >= today - 1).reverse().filter(r => (ncCount[r[1]] = (ncCount[r[1]] || 0) + 1) <= 1).reverse();
    // 핵심 대사: 등장 인물당 최근 2개(총 6개) · 기억: 중대(3)이거나 등장 인물·현재 장소 관련, 최근 5개
    const qc = {};
    const qs = G.db.filter(r => r[0] === 'Q' && who.has(r[1])).reverse().filter(r => (qc[r[1]] = (qc[r[1]] || 0) + 1) <= 2).slice(0, 6).reverse();
    const mo = G.db.filter(r => r[0] === 'MO' && (r[4] === '3' || String(r[3] || '').split('+').some(id => who.has(id) || id === G.curLoc))).slice(-5);
    return [...rows, ...nc, ...qs, ...mo].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  }

  /* ---------- 연대기 원장 H: 한 장면 = 토큰 한 줄 ----------
     D3d 시간(일차+a새벽 d낮 e저녁 n밤) · @L2 장소 · +N5 등장/만남 · -N5 떠남/헤어짐 · xN5 사망
     P4 해당 사건 · E9!s 사건유형+결과(v승리 d패배 k살해 s구출 c완료 f실패 r도주 t합의 b배신)
     N5h+30 호감 · N5e8 감정 · N5r5 관계 · N5t2 트라우마 · N5l+10 충성/신뢰
     F2~F3w 세력관계(a동맹 w전쟁 t교역 v종속 r경쟁 n중립 h비밀협력 c휴전) · F2p-10 세력 평판
     $I3+1 아이템 획득/소실 · ?S2 복선 심음 ?S2h 암시 ?S2r 회수 · Mf+5 주인공 명성 · Mk3 주인공이 비밀X3를 알게 됨 */
  const TOD = { a: '새벽', d: '낮', e: '저녁', n: '밤' };
  const RES = { v: '승리', d: '패배', k: '살해', s: '구출', c: '완료', f: '실패', r: '도주', t: '합의', b: '배신' };
  const NATTR = { h: '호감', e: '감정', r: '관계', t: '트라우마', l: '신뢰' };
  const FREL = { a: '동맹', w: '전쟁', t: '교역', v: '종속', r: '경쟁', n: '중립', h: '비밀협력', c: '휴전' };
  const TOK = /D(\d+)([aden])?|@(L\d+)|([+\-x])([NFP]\d+)|E(\d+)(?:!([a-z]))?|(N\d+)([hertl])([+\-]?\d+)|(F\d+)~(F\d+)([a-z])|(F\d+)p([+\-]\d+)|\$(I\d+)([+\-]\d+)|\?(S\d+)([hr])?|M([fk])([+\-]?\w+)|(P\d+)/g;
  const today = () => +((G.db.find(r => r[0] === 'TM') || [])[1] || 0);
  // 기한이 된 대기 서사: 주인공이 막지 못했으면 화면 밖에서 실현
  const due = () => G.db.filter(r => r[0] === 'PL' && (r[5] || 'WAIT') === 'WAIT' && +r[6] && +r[6] <= today());
  const depName = s => String(s || '').split('+').filter(Boolean).map(id => anyName(id)).join('·');

  /* ---------- 연쇄 붕괴: 예정 서사(PL)의 조건 대상이 사라지면 BROKEN ---------- */
  function gone() {
    const g = new Set();
    G.db.forEach(r => { if (r[0] === 'N' && r[3] === '0') g.add(r[1]); if (r[0] === 'F' && /DST|궤멸/.test(r[5] || '')) g.add(r[1]); if (r[0] === 'P' && ['ST_IGN', 'ST_ALT'].includes(r[4])) g.add(r[1]); });
    (G.ledger || []).forEach(h => String(h).replace(/x([NFP]\d+)/g, (_, id) => g.add(id)));
    return g;
  }
  function ripple() {
    const g = gone(), broke = [];
    G.db.forEach(r => {
      if (r[0] !== 'PL' || !['WAIT', ''].includes(r[5] || '')) return;
      const deps = String(r[3] || '').split('+').filter(Boolean);
      if (deps.some(d => g.has(d))) { r[5] = 'BROKEN'; broke.push(r); }
    });
    return broke;
  }
  const anyName = id => { const r = G.db.find(x => x[1] === id); return r ? (r[2] || id) : id; };
  function decodeH(code) {
    const out = [];
    String(code).replace(TOK, (m, d, td, l, sg, sn, et, er, an, aa, av, f1, f2, fr, fp, fpv, it, iq, fs, fst, mk, mv, pr) => {
      if (d) out.push(`${d}일차${td ? ' ' + TOD[td] : ''}`);
      else if (l) out.push(anyName(l));
      else if (sg) out.push(`${anyName(sn)} ${{ '+': '등장', '-': '떠남', x: sn[0] === 'N' ? '사망' : sn[0] === 'F' ? '궤멸' : '무산' }[sg]}`);
      else if (et) out.push(`${get('EVT' + et.padStart(2, '0'))}${er ? '→' + (RES[er] || er) : ''}`);
      else if (an) {
        const v = aa === 'e' ? get('EMO' + av.replace(/\D/g, '').padStart(2, '0')) : aa === 'r' ? get('R' + av.replace(/\D/g, '').padStart(2, '0')) : aa === 't' ? get('T' + av.replace(/\D/g, '').padStart(2, '0')) : av;
        out.push(`${anyName(an)} ${NATTR[aa]} ${v}`);
      }
      else if (f1) out.push(`${anyName(f1)}↔${anyName(f2)} ${FREL[fr] || fr}`);
      else if (fp) out.push(`${anyName(fp)} 평판 ${fpv}`);
      else if (it) out.push(`${anyName(it)} ${+iq > 0 ? '획득' : '소실'}${Math.abs(iq) > 1 ? ' ×' + Math.abs(iq) : ''}`);
      else if (fs) out.push(`복선「${anyName(fs)}」${{ h: '암시', r: '회수' }[fst] || '심음'}`);
      else if (mk) out.push(mk === 'f' ? `주인공 명성 ${mv}` : `주인공이 비밀「${anyName('X' + mv.replace(/\D/g, ''))}」을 알게 됨`);
      else if (pr) out.push(`사건「${anyName(pr)}」`);
      return m;
    });
    return out.join(' · ') || code;
  }
  // 다음 신규 ID (데이터 AI가 겹치지 않게 쓰도록 알려줌)
  function nextIds() {
    const max = {};
    G.db.forEach(r => [r[1], r[2]].forEach(id => { const m = /^([NLFPISXK])(\d+)$/.exec(id || ''); if (m) max[m[1]] = Math.max(max[m[1]] || 0, +m[2]); }));
    return 'NLFPISXK'.split('').map(p => p + ((max[p] || 0) + 1)).join(' ');
  }

  // 토큰 예산: 넘치면 덜 중요한 종류부터, 그 안에서는 오래된 것부터 잘라냄
  const DROP = ['NR', 'FR', 'MO', 'NC', 'P', 'Q', 'FS', 'PL', 'F', 'VL', 'N', 'L', 'SC', 'ME', 'PG', 'SS', 'TM'];
  function context() {
    let rows = filter();
    const budget = (typeof CFG !== 'undefined' && +CFG.budget) || 3000;
    let size = rows.reduce((s, r) => s + decode(r).length + 3, 0);
    const tierOf = id => (G.db.find(n => n[0] === 'N' && n[1] === id) || [])[11] || 'B';
    const pick = k => { // 같은 종류 안에서는 단역 → 조연 → 주연 순, 오래된 것부터
      for (const t of ['C', 'B', 'A']) { const i = rows.findIndex(r => r[0] === k && tierOf(r[1]) === t && !(r[0] === 'PL' && r[5] === 'BROKEN') && !(r[0] === 'MO' && r[4] === '3')); if (i >= 0) return i; }
      return -1;
    };
    for (const k of DROP) {
      while (size > budget) {
        const i = ['N', 'NC', 'Q', 'VL', 'NR'].includes(k) ? pick(k) : rows.findIndex(r => r[0] === k && !(r[0] === 'PL' && r[5] === 'BROKEN') && !(r[0] === 'MO' && r[4] === '3'));
        if (i < 0) break;
        size -= decode(rows[i]).length + 3; rows.splice(i, 1);
      }
    }
    const led = (G.ledger || []).slice(-8).map(h => '- ' + decodeH(h)).join('\n');
    return (rows.length ? rows.map(r => '- ' + decode(r)).join('\n') : '- (기록 없음)') + (led ? `\n[최근 연대기]\n${led}` : '');
  }

  // 종료 사건 · 비중 없는 사망 단역 · 회수된 복선 · 오래된 인물 변화 이력 → 연대기로 병합 후 활성 DB에서 삭제
  function gc() {
    const recent = G.log.slice(-30).join(' ');
    const out = [];
    G.db.forEach(r => { if (r[0] === 'PL' && ['DONE', 'ALT'].includes(r[5])) r._old = (r._old || 0) + 1; });
    const moLow = G.db.filter(r => r[0] === 'MO' && r[4] !== '3'), moCut = new Set(moLow.slice(0, Math.max(0, moLow.length - 12)));
    G.db = G.db.filter(r => {
      const done = (r[0] === 'P' && ['ST_CMP', 'ST_IGN'].includes(r[4]) && !recent.includes(r[2]))
        || (r[0] === 'N' && r[3] === '0' && ['R00', 'R01', ''].includes(r[7] || '') && !recent.includes(r[2]))
        || (r[0] === 'N' && r[11] === 'C' && !recent.includes(r[2]) && !(G.scene || []).some(o => o.label === r[2]))
        || (r[0] === 'FS' && r[3] === 'REVEAL')
        || (r[0] === 'PL' && ['DONE', 'ALT'].includes(r[5]) && r._old)
        // 인물 변화 이력(NC)·핵심 대사(Q)는 지우지 않고 보관만(기록 패널에서 열람), 불러오기는 filter가 최근 것만
        || moCut.has(r);
      if (done) delete r._old;
      if (done) out.push(decode(r));
      return !done;
    });
    // 연대기 원장이 40줄을 넘으면 오래된 20줄을 해독해 장기 연대기로
    if ((G.ledger || []).length > 40) out.push(...G.ledger.splice(0, 20).map(decodeH));
    if (out.length) G.chronicle = ((G.chronicle ? G.chronicle + ' / ' : '') + out.join(' / ')).slice(-2500);
    return out.length;
  }

  return { BASE, LABEL, ORDER, get, key, decode, decodeH, nextIds, filter, context, gc, ripple, due };
})();
