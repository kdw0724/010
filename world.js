'use strict';
/* world.js — 세계관 만들기(선택형 · 앞 선택에 따라 다음 질문이 바뀜) + 플롯(AI 전체 플롯 / 작가 강제 플롯) */
G.world = LS.get('world', { sel: {}, notes: '' });
G.plot = LS.get('plot', { theme: '', ending: '', ai: '' });

const isB = (...b) => s => b.includes(s.base?.[0]);
const has = (s, id, v) => (s[id] || []).includes(v);
const WORLD_STEPS = [
  { id: 'base', q: '기본 장르', opts: ['판타지', '현대 판타지(헌터·게이트)', '현대', 'SF', '무협', '아포칼립스', '호러'] },
  // 판타지
  { id: 'magic', q: '마법 체계', multi: 1, when: isB('판타지'), opts: ['마나', '정령술', '신성력', '룬 문자', '흑마법', '마법 없음'] },
  { id: 'magicPop', q: '마법은 누가 쓰나', when: s => isB('판타지')(s) && (s.magic || []).length && !has(s, 'magic', '마법 없음'), opts: ['누구나 조금씩', '재능 있는 소수', '귀족·혈통 독점', '금기·박해 대상'] },
  { id: 'race', q: '종족', multi: 1, when: isB('판타지'), opts: ['인간만', '엘프', '드워프', '수인', '마족', '용족', '언데드'] },
  { id: 'monster', q: '몬스터', when: isB('판타지'), opts: ['없음', '야생 몬스터', '던전·마물', '마왕군'] },
  { id: 'demonKing', q: '마왕은 지금', when: s => has(s, 'monster', '마왕군'), opts: ['부활 직전', '이미 군림 중', '봉인됨', '사실 오해받는 존재'] },
  { id: 'dungeon', q: '던전 성격', when: s => has(s, 'monster', '던전·마물'), opts: ['자연 발생', '고대 유적', '신의 시련', '살아있는 던전'] },
  { id: 'civ', q: '문명 수준', when: isB('판타지'), opts: ['고대', '중세', '르네상스', '마도공학'] },
  { id: 'gov', q: '지배 체제', when: isB('판타지'), opts: ['왕국', '제국', '도시국가 연합', '교단 지배'] },
  // 현대 판타지
  { id: 'awaken', q: '능력 획득', when: isB('현대 판타지(헌터·게이트)'), opts: ['게이트 각성', '시스템 상태창', '혈통 유전', '계약·성좌'] },
  { id: 'rank', q: '등급제', when: isB('현대 판타지(헌터·게이트)'), opts: ['F~S 등급', '숫자 레벨', '등급 없음'] },
  { id: 'hunter', q: '헌터 사회', when: isB('현대 판타지(헌터·게이트)'), opts: ['대형 길드 패권', '정부 관리', '무법 경쟁'] },
  { id: 'threat', q: '주요 위협', multi: 1, when: isB('현대 판타지(헌터·게이트)'), opts: ['게이트 몬스터', '던전 브레이크', '이능 범죄자', '외신'] },
  { id: 'system', q: '시스템 성격', when: s => has(s, 'awaken', '시스템 상태창'), opts: ['친절한 안내자', '불친절·기계적', '장난꾸러기', '정체불명의 악의'] },
  // 현대
  { id: 'modern', q: '세부 장르', when: isB('현대'), opts: ['일상', '학원', '오피스', '범죄·스릴러', '의학', '스포츠', '연예계'] },
  { id: 'modernX', q: '특수 요소', multi: 1, when: isB('현대'), opts: ['없음', '초능력', '귀신', '비밀 조직', '타임루프'] },
  { id: 'place', q: '배경 국가', when: isB('현대', '현대 판타지(헌터·게이트)', '아포칼립스', '호러'), opts: ['한국', '일본', '미국', '유럽'] },
  // SF
  { id: 'tech', q: '기술 수준', when: isB('SF'), opts: ['근미래', '사이버펑크', '우주 개척 시대', '은하 제국'] },
  { id: 'ai', q: 'AI·로봇', when: isB('SF'), opts: ['조력자', '위협', '인간과 동등', '없음'] },
  { id: 'alien', q: '외계 생명', when: isB('SF'), opts: ['없음', '우호적', '적대적', '미지'] },
  { id: 'society', q: '사회', when: isB('SF'), opts: ['거대 기업 지배', '연방 민주', '군사 독재', '무정부'] },
  { id: 'cyber', q: '신체 개조', when: s => has(s, 'tech', '사이버펑크'), opts: ['흔함', '부유층 전유물', '불법'] },
  // 무협
  { id: 'martial', q: '무공 수준', when: isB('무협'), opts: ['현실적 무술', '초인적 경공·검기', '신선·우화등선'] },
  { id: 'faction', q: '주요 세력', multi: 1, when: isB('무협'), opts: ['정파 구파일방', '사파', '마교', '황실', '세가'] },
  { id: 'era', q: '시대 분위기', when: isB('무협'), opts: ['평화로운 강호', '정마대전 직전', '혼란한 난세'] },
  // 아포칼립스
  { id: 'cause', q: '멸망 원인', when: isB('아포칼립스'), opts: ['좀비', '핵전쟁', '괴수', '역병', '외계 침공', '이세계 침식'] },
  { id: 'zombie', q: '좀비 특성', when: s => has(s, 'cause', '좀비'), opts: ['느림', '빠름', '진화함', '지능 있음'] },
  { id: 'survivor', q: '생존자 사회', when: isB('아포칼립스'), opts: ['고립된 소수', '생존자 거점', '군벌 지배', '시스템 각성자'] },
  // 호러
  { id: 'fear', q: '공포의 근원', when: isB('호러'), opts: ['귀신·원혼', '괴물', '사이코패스 인간', '정체불명'] },
  { id: 'super', q: '초자연', when: isB('호러'), opts: ['확실히 실재', '모호함', '결국 인간의 짓'] },
  // 공통
  { id: 'origin', q: '주인공 출신', when: s => !!s.base, opts: ['그 세계 토박이', '이세계 전이', '빙의', '회귀', '환생', '게임 접속'] },
  { id: 'meLife', q: '주인공의 원래 삶', when: s => !!s.base, opts: ['평범한 학생', '직장인', '백수·은둔형', '군인·경찰 출신', '운동선수', '의료인', '이 세계 평민', '이 세계 귀족', '이 세계 전사·용병'] },
  { id: 'meFight', q: '싸움 경험', when: s => !!s.base, opts: ['전혀 없음', '주먹다짐 몇 번', '무술·격투기', '실전 경험자'] },
  { id: 'meKnow', q: '이 세계에 대한 지식', when: s => !!s.base, opts: ['전혀 모름', '소설·게임으로 조금', '꽤 앎', '미래까지 앎(회귀)'] },
  { id: 'meMind', q: '주인공 성격', multi: 1, when: s => !!s.base, opts: ['겁 많음', '신중함', '낙천적', '냉정함', '다혈질', '정의감', '이기적', '소심함', '능글맞음', '호기심 많음'] },
  { id: 'gender', q: '주인공 성별', when: s => !!s.base, opts: ['남성', '여성', '지정 안 함'] },
  { id: 'romance', q: '연애 요소', when: s => !!s.base, opts: ['없음', '로맨스', '하렘', '역하렘', '브로맨스'] },
  { id: 'tone', q: '분위기', multi: 1, when: s => !!s.base, opts: ['밝음', '코믹', '모험', '진지', '다크', '잔혹'] }
];

const activeSteps = sel => WORLD_STEPS.filter(st => !st.when || st.when(sel));
function worldText(w = G.world) {
  const sel = w?.sel || {};
  const lines = activeSteps(sel).filter(st => (sel[st.id] || []).length).map(st => `${st.q}: ${sel[st.id].join(', ')}`);
  if (w?.me?.trim()) lines.push('주인공 이름·특징: ' + w.me.trim());
  if (w?.notes?.trim()) lines.push('세계관·특이사항: ' + w.notes.trim());
  return lines.join('\n');
}
function plotText(p = G.plot) {
  const out = [];
  if (p.theme?.trim() || p.ending?.trim()) {
    out.push('[절대 플롯 — 작가 지정, 무조건 지킨다]');
    if (p.theme?.trim()) out.push(`- 스토리 전체 관여: ${p.theme.trim()}\n  → 이야기 전반에 항상 반영한다. 어떤 장면에서도 이 성격이 무너지지 않게 한다.`);
    if (p.ending?.trim()) out.push(`- 결말: ${p.ending.trim()}\n  → 과정이 어떻게 흘러가도 최종 결과는 반드시 이 결말로 수렴한다. 유저 행동으로 이야기가 벗어나면 복선·반전·숨겨진 진실(예: 동료 하나가 사실 마왕이었다) 등으로 자연스럽게 되돌린다. 결말 조건을 성급히 앞당겨 끝내지 않는다.`);
  }
  if (p.ai?.trim()) out.push(`[전체 플롯 (AI 설계) — 큰 흐름을 유지하되 유저 행동에 맞춰 유연하게 조정]\n${p.ai.trim()}`);
  return out.join('\n');
}
const saveWorld = () => LS.set('world', G.world);
// 조사·탐색이 핵심인 이야기인가 (방탈출·추리·수사). 아니면 둘러보기 화살표·눌러서 조사·탐색 선택지를 쓰지 않음
function exploreMode() {
  if (typeof G.world?.explore === 'boolean') return G.world.explore;
  return G.genre === 'mystery' || /방탈출|탈출 게임|추리|수사|탐정|밀실/.test(worldText());
}
// 세계 안에 상태창 같은 시스템 인터페이스가 있는가 (VR 게임·헌터 시스템 등). 없으면 메뉴는 이야기 밖의 도구일 뿐
function sysUI() {
  if (typeof G.world?.sys === 'boolean') return G.world.sys;
  const t = worldText();
  if (/상태창|게임 접속|시스템|게임 세계|가상현실|VR/i.test(t)) return true;
  return t ? false : G.genre === 'vr';
}
const savePlot = () => LS.set('plot', G.plot);

/* ---------- AI 전체 플롯 설계 ---------- */
let plotBusy = false;
async function makePlot(brokenNote) {
  if (plotBusy || typeof CFG === 'undefined' || !CFG.key) return false;
  plotBusy = true;
  try {
    const out = await callOR([
      { role: 'system', content: '너는 장편 인터랙티브 소설의 기획자다. 주어진 세계관과 작가의 절대 플롯을 반드시 만족하는 전체 플롯을 짠다. 도입·전개·위기·절정·결말 5단계, 각 단계 1~2문장, 핵심 인물·갈등·복선 포함. 한국어, 단계 목록만 출력.' },
      { role: 'user', content: `[플레이 모드] ${GENRES[G.genre]?.name || ''}\n[세계관]\n${worldText() || '(자유)'}\n[세계 법칙]\n${G.laws.join('\n') || '(없음)'}\n[스토리 관여 플롯] ${G.plot.theme || '(없음)'}\n[결말 플롯] ${G.plot.ending || '(없음)'}${brokenNote ? `\n\n[재설계 요청] 주인공의 행동으로 다음 예정 서사가 무산됐다: ${brokenNote}\n지금까지의 흐름을 존중해 이후 플롯을 다시 짜되, 결말 플롯은 반드시 유지.\n[기존 플롯]\n${G.plot.ai || ''}\n[현재 상황]\n${window.DICT ? DICT.context() : ''}\n[장기 연대기] ${G.chronicle || '(없음)'}` : ''}` }
    ], { stream: false, max: 700 });
    if (out.trim()) { G.plot.ai = out.trim(); G.plot.aiAuto = true; savePlot(); toast('📜 전체 플롯 설계 완료'); }
    return true;
  } catch (e) { toast('⚠ 플롯 설계 실패: ' + e.message); return false; }
  finally { plotBusy = false; }
}

/* ---------- 패널 ---------- */
PANELS.world = ['🌍 세계관 만들기', () => {
  const sel = G.world.sel || {};
  const steps = activeSteps(sel);
  return `<p class="muted">골라서 누르기만 하면 됩니다. 앞에서 고른 것에 따라 다음 질문이 바뀝니다.</p>
  ${steps.map(st => `<h4>${esc(st.q)}${st.multi ? ' <small class="muted">(여러 개)</small>' : ''}</h4>
    <div class="wchips">${st.opts.map(o => `<button class="wchip${(sel[st.id] || []).includes(o) ? ' on' : ''}" data-ws="${st.id}" data-wv="${esc(o)}">${esc(o)}</button>`).join('')}</div>`).join('')}
  <h4>주인공 이름·나이·특징 (자유 기재)</h4>
  <textarea class="panel-input wnotes" id="wMe" rows="2" placeholder="예: 한도윤, 24세 편의점 알바생. 겁은 많지만 눈치가 빠르다">${esc(G.world.me || '')}</textarea>
  <h4>특이사항 (자유 기재)</h4>
  <textarea class="panel-input wnotes" id="wNotes" rows="3" placeholder="예: 마나는 달의 위상에 따라 강해진다 / 엘프는 멸종 직전">${esc(G.world.notes || '')}</textarea>
  <div class="row-btns" style="margin-top:10px"><button class="hbtn" data-w="save">저장</button><button class="hbtn" data-w="reset">초기화</button></div>
  ${worldText() ? `<h4>AI에 들어가는 세계관</h4><div class="code">${esc(worldText()).replace(/\n/g, '<br>')}</div>` : ''}`;
}];

PANELS.plot = ['📜 플롯 설정', () => `
  <h4>스토리 전체 관여 플롯 <small class="muted">— 항상 유지</small></h4>
  <textarea class="panel-input wnotes" id="plTheme" rows="2" placeholder="예: 하렘 / 성장물 / 복수극">${esc(G.plot.theme)}</textarea>
  <h4>결말 플롯 <small class="muted">— 무조건 이 결과로 수렴</small></h4>
  <textarea class="panel-input wnotes" id="plEnding" rows="2" placeholder="예: 마왕 격파 해피엔딩 (죽이든 꼬시든 동료로 삼든 마왕을 '해결'하는 결과)">${esc(G.plot.ending)}</textarea>
  <h4>AI 전체 플롯 <small class="muted">— 새 게임 시작 시 자동 설계, 직접 수정 가능</small></h4>
  <textarea class="panel-input wnotes" id="plAi" rows="7" placeholder="비워두면 게임 시작 때 AI가 짭니다">${esc(G.plot.ai)}</textarea>
  <div class="row-btns" style="margin-top:10px"><button class="hbtn" data-pl="save">저장</button><button class="hbtn" data-pl="gen">AI로 다시 짜기</button></div>`];

$('panBody').addEventListener('click', async e => {
  const c = e.target.closest('[data-ws]');
  if (c) {
    const id = c.dataset.ws, v = c.dataset.wv, st = WORLD_STEPS.find(x => x.id === id), sel = G.world.sel || (G.world.sel = {});
    const cur = sel[id] || [];
    sel[id] = st.multi ? (cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v]) : (cur[0] === v ? [] : [v]);
    if (id === 'base') Object.keys(sel).forEach(k => { if (k !== 'base' && !activeSteps(sel).some(s => s.id === k)) delete sel[k]; });
    G.world.notes = $('wNotes')?.value ?? G.world.notes; G.world.me = $('wMe')?.value ?? G.world.me;
    SFX.click(); saveWorld();
    const y = $('panBody').scrollTop; openPanel('world'); $('panBody').scrollTop = y;
    return;
  }
  const w = e.target.closest('[data-w]');
  if (w) {
    if (w.dataset.w === 'reset') { if (!confirm('세계관 선택을 모두 지울까요?')) return; G.world = { sel: {}, notes: '' }; }
    else { G.world.notes = $('wNotes').value; G.world.me = $('wMe').value; }
    saveWorld(); toast('🌍 세계관 저장됨'); openPanel('world');
    return;
  }
  const pl = e.target.closest('[data-pl]');
  if (pl) {
    const aiNow = $('plAi').value;
    if (aiNow.trim() !== (G.plot.ai || '').trim()) G.plot.aiAuto = false;
    Object.assign(G.plot, { theme: $('plTheme').value, ending: $('plEnding').value, ai: aiNow });
    savePlot();
    if (pl.dataset.pl === 'gen') {
      if (!CFG.key) return toast('API 키가 필요합니다');
      pl.disabled = true; pl.textContent = '설계 중…';
      await makePlot();
    } else toast('📜 플롯 저장됨');
    openPanel('plot');
  }
});

/* ---------- 한 줄로 새로 시작: 대충 쓴 설명 → AI가 세계관·주인공·플롯을 자세히 만들고 바로 시작 ---------- */
async function quickStart(idea) {
  idea = String(idea || '').trim(); if (!idea) { $('quickIdea').focus(); return; }
  const btn = $('btnQuick'); if (btn.disabled) return;
  LS.set('quickIdea', idea);
  let genre = /방탈출|탈출|추리|미스터리|호러|공포|밀실|수수께끼/.test(idea) ? 'mystery' : /회화|영어|일본어|외국어/.test(idea) ? 'talk' : 'vr';
  const set = j => {
    G.world = { sel: {}, notes: String(j.world || idea).trim(), me: String(j.me || '').trim() };
    if (typeof j.system === 'boolean') G.world.sys = j.system;
    if (typeof j.explore === 'boolean') G.world.explore = j.explore;
    G.plot = { theme: String(j.theme || '').trim(), ending: String(j.ending || '').trim(), ai: String(j.plot || '').trim(), aiAuto: !j.plot, fresh: !!j.plot };
    if (['vr', 'mystery', 'talk'].includes(j.mode)) genre = j.mode;
    saveWorld(); savePlot();
  };
  if (typeof CFG === 'undefined' || !CFG.key) { set({}); toast('키가 없어 예시 이야기로 시작합니다 (설명은 세계관에 저장됨)'); startGame(genre); return; }
  btn.disabled = true; const label = btn.textContent; btn.textContent = '◌ 세계관 만드는 중…';
  try {
    const out = await callOR([
      { role: 'system', content: `너는 인터랙티브 1인칭 소설의 기획자다. 유저가 대충 쓴 설명(오타·반말·짧은 메모 가능)을 존중해 빈 곳을 채워 구체적인 설정을 만든다. 유저가 쓴 내용은 바꾸지 말고 그대로 살린다. 한국어. 아래 JSON 하나만 출력(코드블록 금지):
{"mode":"vr|mystery|talk","title":"작품 제목","world":"세계관 상세(시대·장소·사회·규칙·위험·분위기, 8~12문장)","me":"주인공(이름·나이·직업·성격·능력과 한계·싸움 경험·이 세계에 대해 아는 정도·원하는 것, 3~5문장)","theme":"유저가 이야기 전체에 걸쳐 원한 요소(없으면 빈 문자열)","ending":"유저가 결말을 지정했을 때만 그 결말(아니면 빈 문자열)","plot":"도입·전개·위기·절정·결말 5단계 전체 플롯(각 1~2문장, 핵심 인물·갈등·복선 포함)","opening":"첫 장면 상황 한 문장","system":true|false,"explore":true|false}
explore: 방탈출·추리·수사처럼 조사·탐색이 핵심인 이야기면 true, 아니면 false.
system: 세계 안에 상태창·스킬창 같은 시스템 창이 실제로 있으면 true(VR 게임 접속, 헌터 시스템, 게임 빙의 등), 아니면 false.
mode: 탐색·추리·탈출·공포 위주면 mystery, 외국어 회화 연습이면 talk, 그 외(모험·전투·일상·로맨스 등) vr.` },
      { role: 'user', content: idea }
    ], { stream: false, max: 1600 });
    const j = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
    if (j.opening) j.world = `${j.world || ''}\n첫 장면: ${j.opening}`;
    if (j.title) j.world = `제목: ${j.title}\n${j.world}`;
    set(j); toast('🌍 세계관 완성 — 시작합니다');
  } catch (e) { set({}); toast('⚠ 세계관 자동 생성 실패, 쓴 내용 그대로 시작: ' + e.message); }
  finally { btn.disabled = false; btn.textContent = label; }
  startGame(genre);
}
$('btnQuick').onclick = () => { SFX.ding?.(); quickStart($('quickIdea').value); };
$('quickIdea').value = LS.get('quickIdea', '');
