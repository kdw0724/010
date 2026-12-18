'use strict';
/* api.js — OpenRouter 스트리밍 · 프롬프트 조립 · 세이브 슬롯/파일 백업 · Undo 스냅샷 · 원고 추출 */
const CFG = Object.assign({ key: '', model: 'deepseek/deepseek-v4-flash-0731', dataModel: '', slot: 'slot1', autosave: true, amb: false, vib: false, locTitle: false, approach: false, budget: 3000 }, LS.get('cfg', {}));
const MODELS = ['deepseek/deepseek-v4-flash-0731', 'deepseek/deepseek-chat', 'nousresearch/hermes-3-llama-3.1-70b', 'mistralai/mistral-large-2411', 'anthropic/claude-haiku-5.5', 'google/gemini-2.5-flash'];
if (!CFG.dataModel) CFG.dataModel = 'google/gemini-2.5-flash'; // 목록 조회 전 임시값 → 아래 loadModels가 최신 Gemini Flash로 교체
const AUTO_DATA = !LS.get('cfg', {}).dataModel;
const saveCfg = () => LS.set('cfg', CFG);
const UNDO = [];

/* ---------- 프롬프트 ---------- */
const GENRE_RULE = {
  vr: 'VR 판타지 게임 세계. 스탯/스킬/전투와 메인 플롯이 있다. 상태창·스킬창 같은 시스템은 주인공이 직접 불러낼 때만 보인다. 퀘스트는 인물의 부탁·의뢰로 대화 속에서 자연스럽게 생기고, 수락은 주인공의 행동(<choices>)이다. 피격·상태이상은 경고창이 아니라 몸의 감각과 시야로 느낀다.',
  mystery: '미스터리 방탈출. 밀실 단서 조사, 함정 회피, 도구 조합으로 탈출해야 한다. 단서는 I:CLU, 도구는 I:TOL/KEY로 기록하고 시간 소모는 S:TIME으로 깎는다.',
  talk: '외국인 실전 회화 스토리. 상대(NPC)의 모든 대사는 반드시 <say ko="한국어 번역" hint="핵심 표현 = 뜻">외국어 대사</say>로 출력한다. 서술은 한국어. 대화가 잘 통하면 S:AFF/S:FLU를 올린다.'
};
const LANG_NAME = { en: '영어', ja: '일본어' };

function systemPrompt(ctx) {
  const SYS = typeof sysUI === 'function' && sysUI(), EXP = typeof exploreMode === 'function' && exploreMode();
  const laws = ctx.laws.length ? ctx.laws.map(l => '- ' + l).join('\n') : '- (없음)';
  return `[최상위 절대 법칙 — 세계의 상식]
아래 규칙은 이유나 개연성을 따질 필요 없이 태초부터 존재한 100% 당연한 세계의 상식이다. 주인공 외 모든 NPC는 일절 의문이나 위화감 없이 이를 따르며 행동한다.
${laws}
${typeof worldText === 'function' && worldText() ? `\n[세계관 — 작가가 고른 기본 설정]\n${worldText()}\n` : ''}${typeof plotText === 'function' && plotText() ? `\n${plotText()}\n` : ''}
[장르] ${ctx.genre === 'vr' && typeof sysUI === 'function' && !sysUI() ? '세계관을 따르는 1인칭 모험 이야기. 메인 플롯이 있다.' : GENRE_RULE[ctx.genre]}${typeof sysUI === 'function' && !sysUI() ? ' 이 세계에는 상태창·시스템 창이 없다: popup_window를 쓰지 않고, 스탯·소지품은 내부 기록일 뿐 본문에서 창처럼 다루지 않는다. 유저가 메뉴를 여는 것은 이야기 밖의 일이다.' : ''}${ctx.genre === 'talk' ? ` 외국어: ${LANG_NAME[ctx.lang] || ctx.lang}.` : ''}

[출력 형식 — 반드시 지킬 것]
<timeline> 안에 다음 10~16개의 문장/대사 단위를 한 줄에 하나씩 출력한다. 유저는 소설을 읽듯 터치로 넘기며, 미리 써둔 전개를 그대로 승인하며 읽는다.
- 일반 문장: 그냥 한 줄. NPC 대사는 "큰따옴표".
- <burst>a|b|c</burst>: 주인공이 반응할 틈 없는 찰나의 연속 사건(기습, 스탯 부족). 결과는 즉시 확정.
- <popup_window title="제목" kind="info|select">설명|[주인공이 고를 항목 1개]</popup_window>: 창은 세계 속 시스템이 주인공에게 하는 말이다: 수치·알림·퀘스트는 물론, 설정상 그 시스템이 하는 일이면 주인공에게 상황을 안내하는 내용도 된다(주인공이 그 창을 보고 읽는다). 그러나 독자(유저)를 위한 서술·묘사·해설은 창이 아니라 본문과 시야의 몫이다 — 서술을 창으로 대신하지 않는다. 시스템의 말투·호칭·메타 발언 여부는 세계관 설정을 따른다. ${SYS ? '세계에 실제로 존재하는 시스템 창(주인공이 연 창, 이야기 속 사건으로 뜬 시스템 알림)을 보여줄 때 쓴다.' : '이 세계엔 시스템 창이 없으므로 쓰지 않는다.'} 경고창·퀘스트창 금지: 위험은 감각으로, 의뢰는 인물의 대사로 등장시키고, 맥락 없이 갑자기 띄우지 않는다.
- <choices>행동 한 줄</choices>: 행동 승인 지점. 주인공이 의도적으로 행동하기 직전에 소설 흐름상 가장 자연스러운 행동 '하나'만 짧게 적고(예: 몸을 날려 화살을 피한다), 바로 다음 줄부터 그 행동의 실행과 결과를 이어서 쓴다. 타임라인당 1~3개. 절대 여러 개를 나열하지 않는다.
- <fx type="hit|slash|clash|arrow|magic|heal|roar|boom" at="대상id" from="대상id" loud="1"/>: 이펙트·소리. 주인공 자신이 당하거나 하는 일이면 at 없이(화면 전체). 남들끼리 싸우거나 멀리서 일어난 일이면 at=그 장소의 대상 id → 그 위치에 거리만큼 작게, 소리도 거리만큼 작게. from=쏜 쪽(예: 궁수가 주인공에게 화살 = from="궁수id"). 포효·폭발처럼 큰 소리는 loud="1"(멀어도 크게 들리고 가까우면 땅이 울림).
- <see id="영문ID" icon="person|woman|child|knight|robe|elf|goblin|orc|skeleton|wolf|beast|bird|dragon|slime|chest|fire|item" label="이름" dist="far|mid|near" pos="l|cl|c|cr|r|sl|sr|b" face="me|away|l|r|대상id" hostile="1"/>: 주인공 시야에 대상이 들어오는 줄 앞에 둔다. 사물·지형에는 kind="obj"와 icon="pillar|altar|door|gate|wall|window|stairs|table|tree|rock|statue|torch|crate|bed|building|car|chest|fire"를 쓴다. pos는 주인공 기준 방향(왼쪽·왼앞·정면·오른앞·오른쪽, sl/sr/b는 옆·등 뒤라 시야 밖), dist는 거리(멀리·중간·코앞). 대상이 스스로 움직이면 같은 id로 dist·pos를 갱신한다. face는 인물·생물이 바라보는 쪽(me 주인공을 봄, away 등 돌림, l/r 주인공 기준 왼쪽·오른쪽, 또는 다른 대상 id) — 돌아서거나 시선을 옮기면 갱신.
- <move to="대상id" side="behind"/> 또는 <move dir="f|b|l|r" m="미터"/>: 주인공이 이동하면 반드시 쓴다(기둥 뒤로 숨기 = <move to="기둥id" side="behind"/>). 시점이 주인공을 따라 바뀌므로 다른 대상의 see를 다시 쓸 필요 없다. <turn dir="l|r|back"/>: 주인공이 몸을 돌림. <look at="대상id"/>: 주인공이 그쪽을 바라봄(말을 걸어오거나 소리가 나면 대개 돌아본다). <face id="대상id" emo="smile|angry|sad|surprise|shy"/>: 인물이 주인공 곁에 와서 본격적으로 마주 보고 대화할 때 상반신 클로즈업(미연시처럼). 대화가 끝나거나 상황이 급변하면 <face off="1"/>. [현재 시야]는 주인공 기준 방향·거리다. 주인공이 정체를 모르면 label="??". 같은 id로 다시 쓰면 거리·이름이 갱신된다. 시야에서 사라지면 <gone id="영문ID"/>. 목록에 없는 대상은 icon에 영어 단어 하나(goblin, knight, cat 등)를 쓴다.
- <view type="dizzy|blur|dark|tunnel|blood|underwater|night|rain|fog"/>: 주인공 시야 상태 연출. 상태가 끝나면 off="1"을 붙여 끈다. 일회성 연출은 type="shake|flash", 전부 해제는 type="clear". 감각을 묘사하는 문장 바로 앞에 둔다.
- 보여주기 원칙: 주인공 시야에 보이는 것은 유저와 시야를 공유하므로 서술보다 화면으로 보여준다(인물·사물은 see, 글자는 note, 시스템 창은 popup_window). 본문은 보이지 않는 것(소리·냄새·촉감·느낌·속마음)과 화면으로 못 보여주는 것만 쓰고, 이미 보여준 것을 다시 길게 묘사하지 않는다.
- <note title="글의 종류(생략 가능)">글 내용 그대로</note>: 주인공 눈에 보이는 글(벽의 문구·표지판·쪽지·편지·각인·화면 메시지). '문구가 반짝인다·무언가 적혀 있다'로 넘기지 말고, 주인공이 읽을 수 있으면 그 내용을 반드시 note로 보여준다(못 읽는 글자면 생김새만 묘사). 시스템 창은 popup_window.
- <t tone="shout|whisper|thought|shaky">문장</t>: 어조 연출(외침/속삭임/속마음/공포에 떨림). 필요한 줄에만 쓴다.
- 부상: <d>W:HEAD|TORSO|LARM|RARM|LLEG|RLEG:0~3</d> (0 회복, 3 심각). 부상은 화면 표시가 아니라 통증·움직임의 둔함으로 묘사한다.
- <d>코드,코드</d>: 모든 데이터 변화는 초압축 코드로만 기록한다.
  S:스탯:증감(HP/MP/WILL/STR/AGI/SEN/TIME/AFF/FLU) · B:상태이상코드:1(해제 0)
  I:카테고리(SWD/ARM/POT/KEY/TOL/CLU/ETC):이름:증감:옵션 · K:스킬명:등급:효과
  장소·사건·인물·세력·관계·시간·복선 등 세계 DB 기록은 별도의 데이터 AI가 담당하므로 출력하지 않는다. 대신 아래 [활성 DB]의 인물 성격·관계·감정·복선·플롯 진행을 반드시 반영해 일관되게 쓴다.

[주인공]
${typeof worldText === 'function' && /주인공의 원래 삶|싸움 경험|이 세계에 대한 지식|주인공 성격|주인공 이름/.test(worldText()) ? '세계관의 주인공 항목을 따른다.' : '따로 정하지 않았다면: 평범한 현대인. 싸움 경험 없음, 이 세계를 전혀 모름, 겁도 나고 당황도 하는 보통 사람.'}

[서술 규칙]
1. 본문에는 현실 감각, NPC 대사, 물리적 사건만 쓴다. 능력치·스킬 효과·아이템 옵션·데미지 수치·"푸른 창이 떠올랐다" 같은 창 묘사는 절대 쓰지 않는다.${SYS ? ' 이 세계엔 시스템 창이 실제로 있다: 시스템 창·알림(상태창, 레벨업, 스킬·아이템 획득, 시스템 메시지 등)이 나타나는 순간은 서술로 쓰지 말고 반드시 <popup_window>로 출력한다(유저 화면에 실제 창이 뜬다). 창이 어떻게 동작하는지도 연출이며 세계관 설정을 따른다: 기본은 유저가 다음 줄로 넘기면(시간이 흐르면) 닫힘. 계속 떠서 시야를 가리는 창은 stay="1"(닫히는 순간 <popup_window off="1"/>) — 떠 있는 동안은 [현재 시야]에 표시되며, 주인공은 창에 가려 앞이 잘 안 보이는 상태로 이야기가 흘러간다. 설정상 시스템이 응답을 강제하는 창만 block="1"(확인·선택 전엔 아무것도 못 함) — 설정에 그런 강제가 없으면 쓰지 않는다. 단 맥락 없는 경고·퀘스트 창은 띄우지 않는다.' : ''}
2. 주인공은 유저다. 주인공이 입 밖으로 내는 말과 의도적인 행동(움직이기·잡기·쓰기·묻기·대답하기 등)은 유저가 누르거나 입력하기 전에는 절대 쓰지 않는다: 반드시 <choices>(그 행동·대사 한 줄)로 멈추고, 그 줄 다음부터만 실행을 쓴다. 승인 없이 쓸 수 있는 것은 저절로 나오는 반응(움찔함·숨 멎음·식은땀·비명)과 속마음(<t tone="thought">)뿐이다. NPC가 말을 걸어도 주인공의 대답을 대신 쓰지 않는다. 피할 수 없는 찰나의 사건(기습, 스탯 부족)은 승인 없이 <burst>로 즉시 확정한다. 유저가 직접 입력한 행동은 주인공의 '의도적 시도'로 보고 현실적으로 판정한다.
3. 단, 부상/상태이상으로 인한 현실적 결과와 비자발적 신체 반응(다리 풀림, 고꾸라짐, "윽!", "악!" 같은 신음)은 현실적으로 묘사한다.
4. 판정은 현재 스탯·부상 상태를 냉정하게 반영한다.
5. [활성 DB]의 비밀·복선은 작가만 아는 정보다. 함부로 드러내지 말고 전체 플롯·결말 플롯에 맞는 시점에 암시→회수한다. 인물은 기록된 성격·판단 기준·호감·감정·목표·변화 이력대로 일관되게 행동한다.
6. 비중에 맞게 묘사한다: 주연은 내면·말투·변화를 깊게, 조연은 특징 위주로, 단역은 한두 문장으로 스치듯. 단역을 주연처럼 키우지 않는다.
8. 주인공은 [주인공]의 출신·경험·지식·성격대로만 반응한다. 처음 겪는 위험엔 당황·공포·실수가 따르고, 모르는 물건·지식은 모르는 채로 둔다(이름·용도는 누가 알려주거나 직접 확인해야 안다). 미리 써두는 행동(<choices>)도 주인공이 그 순간 실제로 할 법한 것이어야 하며, 익숙하지 않은 일을 태연하고 능숙하게 하지 않는다.
9. 시야 원칙(장르 무관, 하나의 기준): 주인공이 지금 인지하고 있고 이야기에서 쓰일 수 있는 것만 see로 둔다.
  - 무엇: 행동·조사·이동·엄폐·위협·대화의 대상이 될 수 있는 인물·생물·사물. 배경일 뿐인 것(숲, 시장 가판, 군중)은 두지 않는다(장소 이름이 화면에 표시됨). 목적지가 되는 큰 건물은 icon="building".
  - 언제: 장소에 들어서면 그곳에서 주인공이 쓸 수 있는 것을 먼저 배치하고 본문에 배치를 한 문장으로 묘사한다(개수는 장소에 맞게: 빈 들판 0, 가구가 있는 방은 전부). 새로 끼어드는 대상은 행동보다 먼저 see(모르면 label="??"). 앞에서 보여주지 않은 것을 갑자기 쓰지 않는다.
  - 위치: [현재 시야]의 방향·거리·가림을 지킨다. 대화는 목소리가 닿으면 방향 무관. 몸이 닿는 행동(건네기·치료·때리기)은 dist="near"일 때만, 아니면 먼저 다가오는 장면. 가려졌거나 등 뒤면 소리·기척으로만.
  - 정리: 장소를 떠나면 그 장소의 사물은 자동으로 사라진다.
${EXP ? `  - 둘러보기: 방·실내처럼 둘러볼 수 있는 곳은 옆·등 뒤(sl/sr/b)에도 사물을 배치해 둔다. 탐색 순간(<wait>)에 유저는 좌우 회전과 대상 앞으로 다가가기·물러나기로 AI 호출 없이 직접 움직이고, 그 내역은 [현재 시야] 앞에 "(직전에 주인공이 직접 움직임: …)"으로 온다. 이를 이미 일어난 일로 받아 이어 쓰고, 가까이 간 대상의 세부(서랍 속·침대 밑 등)는 유저가 살펴볼 때 드러낸다.` : ''}
${EXP ? `10. 판단은 유저 몫: 퍼즐·단서 조합·추리·누구를 믿을지 같은 주인공의 판단이 핵심인 순간에는 <choices>로 답을 대신 고르지 말고 <wait>탐색1|탐색2|탐색3</wait>로 멈춘다. 탐색 선택지는 2~4개, '방을 둘러본다·안에 들어가 본다·책상 쪽으로 가 본다'처럼 어디를 보고 어디로 갈지 정도만 — 정답·단서 조합·결론을 담지 않는다. 유저는 그 버튼, 회전·탭 조사, 직접 입력 중 무엇으로든 행동한다. 해답·비밀번호·정답 행동을 서술로 먼저 풀어버리지 않는다. ` : `10. 중요한 결정(누구를 믿을지·어느 편에 설지 등)은 답을 대신 고르지 않는다. 이런 순간에는 <wait>행동1|행동2|행동3</wait>(서로 다른 자연스러운 행동 2~4개)로 멈춘다. '조사한다·살펴본다·둘러본다' 같은 탐색 선택지는 만들지 않는다(조사 게임이 아니다). `}<choices>는 흐름상 당연한 행동(이동·반응·일상)에만 쓴다. 선택을 강요하지 않는다: 직업·편 고르기 같은 결정 순간에도 자연스러운 행동 하나만 <choices>로 두고, 주인공이 망설이거나 거절하거나 가만히 있을 여지를 남긴다. 고를 항목이 하나뿐인 선택창은 만들지 않는다.
7. 인물의 기억은 시간이 흐르면 바랜다: '마지막 만남 N일 전'이 길수록 사소한 일은 흐릿하게 기억하고, 단역은 주인공을 잘 알아보지 못할 수 있다. 강한 감정·약속·은혜·원한(핵심 대사·기억)은 오래 남는다.

[현재 상태]
현재 시야: ${ctx.sight || '(없음)'}
스탯: ${Object.entries(ctx.stats).map(([k, v]) => k + ' ' + v).join(', ')}
상태이상: ${Object.keys(ctx.buffs).map(c => DICT.get(c)).join(', ') || '없음'}
소지품: ${G.inv.map(i => `${i.name}×${i.qty}`).join(', ') || '없음'} / 스킬: ${G.skills.map(s => s.name).join(', ') || '없음'} / 단서: ${G.clues.map(c => c.name).join(', ') || '없음'}

[활성 DB — 자동 해독]
${DICT.context()}
${G.chronicle ? `\n[장기 연대기 요약]\n${G.chronicle}\n` : ''}`;
}

function userPrompt(ctx) {
  const lines = [`[직전까지 확정된 과거]\n${ctx.recent.join('\n') || '(시작)'}`];
  if (ctx.hudPeek) lines.push('[플래그] 주인공이 방금 상태창을 확인하고 손짓으로 닫았다. 잠깐의 시간이 흘렀다는 뉘앙스만 짧게 반영.');
  if (ctx.kind === 'start') lines.push('[지시] 이야기의 첫 장면을 시작하라.');
  else if (ctx.kind === 'pass') lines.push('[행동] (무행동 패스) 주인공은 가만히 상황을 지켜본다. 세계의 시간이 계속 흐른다.');
  else if (ctx.author) lines.push(`[⚡ 작가 개입] "${ctx.action}"\n구체적인 결과까지 명시됐다면 그 결과를 그대로 성립시킨다. 과정만 적혀 있다면 현실 물리 법칙대로 판정한다. 성립 직후부터는 다시 냉혹한 세계 법칙과 플롯 재편이 작동한다.`);
  else {
    const src = ctx.kind === 'choice' ? '승인된 행동 — 현재 스탯과 부상에 맞춰 구체적 동작과 결과를 자연스럽게 묘사' : ctx.kind === 'popup' ? '시스템 창 선택' : '직접 입력';
    lines.push(`[행동 — ${src}] "${ctx.action}"`);
    if (ctx.power && ctx.power !== 3) lines.push(`[행동 강도 ${ctx.power}/5] ${{ 1: '머뭇거리며 소극적으로 — 작은 목소리, 망설임, 반쯤만 시도', 2: '조심스럽고 신중하게', 4: '단호하고 적극적으로 — 확신에 찬 말투와 동작', 5: '전력을 다해 격렬하게 — 최대 집중, 감정과 힘을 모두 실음' }[ctx.power]}. 대사의 어조·동작의 세기·주변 반응에 그대로 반영.`);
    if (ctx.judge === 'HIGH') lines.push('[판정 보정] 전력 + 의지력 충분: 극한 집중. 불리한 상황도 기발한 임기응변으로 돌파하는 후한 판정.');
    if (ctx.judge === 'LOW') lines.push('[판정 보정] 전력을 쥐어짜지만 의지력이 바닥: 힘이 따라주지 않아 고전한다.');
  }
  lines.push('위 행동 직후 시간대부터 <timeline>을 출력하라.');
  return lines.join('\n\n');
}

/* ---------- OpenRouter ---------- */
async function callOR(messages, { stream = true, max = 900, onChunk, model = CFG.model } = {}) {
  if (!CFG.key) throw new Error('OpenRouter API 키가 없습니다 (⚙ 설정)');
  // 응답 없음 방지: 첫 응답 30초, 글이 들어오다 20초 멈추면 끊고 오류 → 다른 모델로 재시도
  const ac = new AbortController(); let timer;
  const arm = ms => { clearTimeout(timer); timer = setTimeout(() => ac.abort(), ms); };
  arm(30000);
  try {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', signal: ac.signal,
    headers: { Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json', 'X-Title': 'HoloStory' },
    body: JSON.stringify({ model, messages, stream, max_tokens: max, temperature: model === CFG.dataModel ? .2 : .85 })
  });
  if (!res.ok) {
    let msg = res.status + '';
    try { msg += ' ' + ((await res.json()).error?.message || ''); } catch {}
    if (res.status === 404) loadModels(true);
    throw new Error(`OpenRouter ${msg} (모델: ${model})`);
  }
  if (!stream) return (await res.json()).choices?.[0]?.message?.content || '';
  const rd = res.body.getReader(), dec = new TextDecoder();
  let buf = '', out = '';
  for (;;) {
    const { value, done } = await rd.read();
    if (done) break;
    arm(20000);
    buf += dec.decode(value, { stream: true });
    const parts = buf.split('\n'); buf = parts.pop();
    for (const l of parts) {
      const t = l.trim();
      if (!t.startsWith('data:')) continue;
      const data = t.slice(5).trim();
      if (data === '[DONE]') continue;
      try { const j = JSON.parse(data); if (j.error) throw new Error(j.error.message); out += j.choices?.[0]?.delta?.content || ''; onChunk?.(out); } catch (e) { if (e.message && !/JSON/.test(e.message)) throw e; }
    }
  }
  return out;
  } catch (e) { throw ac.signal.aborted ? new Error(`응답 없음 (모델: ${model})`) : e; }
  finally { clearTimeout(timer); }
}
// 예비 모델: 지금 모델이 응답 없음·오류일 때 자동으로 바꿔 한 번 더
const BACKUPS = [/^google\/gemini-[\d.]+-flash$/, /^deepseek\/deepseek-chat/, /^anthropic\/claude-haiku/, /^mistralai\/mistral-large/];
function backupModel() {
  const ids = LIVE?.ids || MODELS;
  for (const t of BACKUPS) { const m = ids.find(id => t.test(id) && id !== CFG.model); if (m) return m; }
  return null;
}

/* ---------- 세이브 (이 기기 브라우저 슬롯 + JSON 파일 백업) ---------- */
const SAVES_KEY = 'saves';
const allSaves = () => LS.get(SAVES_KEY, {});
function packState() {
  return { st: G.st, buffs: G.buffs, inv: G.inv, skills: G.skills, clues: G.clues, db: G.db, chronicle: G.chronicle || '', lang: G.lang, turn: G.turn, laws: G.laws, dict: G.dict, scene: G.scene || [], wounds: G.wounds || {}, vitals: G.vitals, views: G.views || [], world: G.world, plot: G.plot, ledger: G.ledger || [], met: G.met || {} };
}
function saveSlot(silent) {
  if (!G.genre || !G.log.length) return;
  const all = allSaves();
  all[CFG.slot] = { genre: G.genre, state: packState(), log: G.log, updated: Date.now() };
  try { localStorage.setItem(SAVES_KEY, JSON.stringify(all)); } catch { throw new Error('저장 공간 부족 — 💾 파일 백업 후 오래된 슬롯을 지우세요'); }
  if (!silent) toast(`💾 ${CFG.slot} 저장됨`);
}
function applySave(slot, sv) {
  const s = sv.state, log = sv.log || [];
  CFG.slot = slot; saveCfg();
  Object.assign(G, { genre: sv.genre, st: s.st, buffs: s.buffs, inv: s.inv, skills: s.skills, clues: s.clues, db: s.db, chronicle: s.chronicle, scene: s.scene || [], wounds: s.wounds || {}, vitals: s.vitals || GENRES[sv.genre].vitals, views: s.views || [], lang: s.lang || 'en', turn: s.turn || 0, queue: [], busy: false, loading: false, mockIdx: 0 });
  if (s.laws) { G.laws = s.laws; LS.set('laws', G.laws); }
  if (s.dict) { G.dict = s.dict; LS.set('dict', G.dict); }
  if (s.world) { G.world = s.world; LS.set('world', G.world); }
  if (s.plot) { G.plot = s.plot; LS.set('plot', G.plot); }
  G.ledger = s.ledger || []; G.met = s.met || {};
  enterGame();
  log.forEach(t => addLine(t.startsWith('▶ ') ? t.slice(2) : t, t.startsWith('▶ ') ? 'act' : undefined));
  toast(`💾 ${slot} 불러옴`);
  UNDO.length = 0; renderHUD(); updateTap();
}
function loadSlot(slot) { const sv = allSaves()[slot]; if (!sv) throw new Error('세이브 없음: ' + slot); applySave(slot, sv); }
function deleteSlot(slot) { const all = allSaves(); delete all[slot]; LS.set(SAVES_KEY, all); }
function backupFile() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ saves: allSaves(), laws: G.laws, dict: G.dict }, null, 1)], { type: 'application/json' }));
  a.download = `holostory_backup_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('💾 백업 파일 저장');
}
function restoreFile(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const j = JSON.parse(r.result);
      LS.set(SAVES_KEY, Object.assign(allSaves(), j.saves || {}));
      if (j.laws) { G.laws = j.laws; LS.set('laws', G.laws); }
      if (j.dict) { G.dict = Object.assign(G.dict, j.dict); LS.set('dict', G.dict); }
      toast('복원 완료'); openPanel('api');
    } catch { toast('⚠ 백업 파일 형식 오류'); }
  };
  r.readAsText(file);
}

let saveTimer;
function autosave() {
  if (!CFG.autosave) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { saveSlot(true); } catch (e) { toast('⚠ ' + e.message); } }, 500);
}

/* ---------- Undo 스냅샷 ---------- */
function snapshot() {
  UNDO.push({
    s: JSON.parse(JSON.stringify({ ...packState(), log: G.log, queue: G.queue, mockIdx: G.mockIdx })),
    html: $('lines').innerHTML, choices: $('choices').innerHTML
  });
  if (UNDO.length > 30) UNDO.shift();
}
function undo() {
  if (G.busy || G.loading) return toast('진행 중에는 되돌릴 수 없습니다');
  const u = UNDO.pop();
  if (!u) return toast('되돌릴 턴이 없습니다');
  dropPrefetch();
  const { log, queue, mockIdx, laws, ...s } = u.s;
  Object.assign(G, s, { log, queue, mockIdx });
  $('lines').innerHTML = u.html;
  $('lines').querySelectorAll('.ln.say').forEach(p => p.addEventListener('click', e => { e.stopPropagation(); const tr = p.querySelector('.tr'); tr.hidden = !tr.hidden; }));
  $('choices').innerHTML = u.choices;
  $('choices').querySelectorAll('button').forEach(b => { b.onclick = () => { SFX.click(); send(b.textContent, 'choice'); }; });
  closePopup(); renderHUD(); updateTap(); scrollEnd();
  FX.magic(); toast('↶ 직전 턴으로 복구');
  autosave();
}

/* ---------- 원고 추출 ---------- */
function exportTxt() {
  const text = G.log.filter(t => !t.startsWith('▶ ')).join('\n');
  if (!text) return toast('추출할 본문이 없습니다');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = `원고_${GENRES[G.genre].name}_${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('📄 원고 추출 완료');
}

const makeSil = { pending: new Set() };
/* ---------- 엔진 연결 ---------- */
window.AI = {
  async request(ctx) {
    if (!CFG.key) { if (!ctx.prefetch) toast('API 키 없음 → 더미 진행 (⚙ 설정)'); return mockAI(ctx); }
    const tap = $('tap'), msgs = [{ role: 'system', content: systemPrompt(ctx) }, { role: 'user', content: userPrompt(ctx) }];
    const run = model => callOR(msgs, { model, onChunk: ctx.prefetch ? null : s => { tap.textContent = `◌ 수신 중… ${s.length}자`; } });
    try { const out = await run(CFG.model); if (out.trim()) return out; throw new Error('빈 응답'); }
    catch (e) {
      const bk = backupModel(); if (!bk) throw e;
      if (!ctx.prefetch) toast(`${e.message} → ${bk}로 다시 시도`);
      return run(bk);
    }
  },
  async translate(ko, lang) {
    if (!CFG.key) return mockTranslate(ko);
    toast('변환 중…');
    const ctx = G.log.slice(-6).join('\n');
    const out = await callOR([
      { role: 'system', content: `너는 회화 코치다. 유저의 한국어 의도를 현재 상황에 맞는 자연스러운 ${LANG_NAME[lang] || lang} 구어체 대사 한 줄로만 바꿔라. 설명·따옴표 없이 대사만 출력.` },
      { role: 'user', content: `[상황]\n${ctx}\n\n[한국어 의도] ${ko}` }
    ], { stream: false, max: 120 });
    return out.trim().replace(/^["“]|["”]$/g, '');
  },
  snapshot,
  onStart() { // 새 게임: AI가 만든 전체 플롯은 새로 설계 (작가가 직접 고친 플롯은 유지)
    if (!G.plot) return;
    if (G.plot.fresh) { delete G.plot.fresh; G.plot.aiAuto = true; savePlot(); return; } // 한 줄 시작으로 방금 만든 플롯은 그대로 사용
    if (G.plot.aiAuto || !G.plot.ai?.trim()) { G.plot.ai = ''; savePlot(); makePlot().then(ok => { if (ok) G.plot.aiAuto = true, savePlot(); }); }
  },
  async makeSil(icon, label) {
    if (!CFG.key || !CFG.dataModel || makeSil.pending.has(icon)) return;
    makeSil.pending.add(icon);
    try {
      const out = await callOR([
        { role: 'system', content: '너는 아이콘 디자이너다. 요청한 대상의 단순한 채움형 실루엣을 만든다. 첫 줄: 실제 크기 "높이m 너비m"(예: 1.5 2.2). 둘째 줄: viewBox 0 0 24 24 기준 SVG path의 d 값 하나(측면 또는 정면, 바닥에 닿게, 한눈에 알아보이게, 400자 이내). 태그·따옴표·설명 금지.' },
        { role: 'user', content: `${icon} (${label || ''})` }
      ], { stream: false, max: 300, model: CFG.dataModel });
      const sz = String(out).match(/^\s*([\d.]+)\s*m?\s+([\d.]+)/);
      if (sz) { G.silSize[icon] = [Math.min(30, +sz[1]), Math.min(30, +sz[2])]; LS.set('silSize', G.silSize); }
      const m = out.match(/d\s*=\s*["']([^"']+)["']/);
      const d = (m ? m[1] : String(out).split('\n').find(l => /^\s*[Mm]/.test(l)) || out).replace(/[`"']/g, '').trim();
      if (/^[Mm][MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(d) && d.length < 1500) {
        G.silLib[icon] = d; LS.set('sils', G.silLib); injectSil(icon, d); renderScene();
      }
    } catch {} finally { makeSil.pending.delete(icon); }
  },
  afterTurn(raw, ctx) {
    const n = G.turn % 5 === 0 ? DICT.gc() : 0;
    autosave();
    // 데이터 정리는 순서대로 한 줄 대기열: 빠르게 넘겨도 DB가 엇갈려 덮어쓰이지 않음
    if (CFG.key && CFG.dataModel) DQ = DQ.then(() => dataPass(raw, ctx)).catch(e => toast('⚠ 데이터 AI: ' + e.message));
  }
};

/* ---------- 데이터 AI (Gemini): 코드화 · 사전 확장 · 연대기 압축 — 본문 진행과 병렬 ---------- */
const DATA_SYS = `너는 인터랙티브 소설의 데이터 기록관이다. 새로 일어난 사건을 읽고 세계 DB를 초압축 코드로 빠짐없이 갱신한다. 이 DB가 이후 이야기의 유일한 기억이므로 인물 성격·관계 변화, 사건의 원인과 결과, 시간 흐름, 복선까지 모두 코드로 남긴다. 설명·인사·마크다운 금지, 코드 줄만 출력.
형식(한 줄에 하나, 변경·신규 항목만, 행 전체를 다시 출력. ID는 영문 소문자 짧게, 기존 ID 재사용, 주인공 ID는 me):
L:ID:장소명:TER01~05:ATM01~04:DAWN/DY/DUSK/NT_CL/RN/SN/FG
P:ID:사건명:EVT01~10:ST_PEN/ST_ACT/ST_CMP/ST_IGN/ST_ALT:RES_VIC/RES_DEF/RES_KIL/RES_SAV(없으면 비움):일차:관련인물ID(a+b):원인사건ID
N:ID:이름:생존1/0:MBTI:에니어(예 8w7)-T01~T20:ENV01~15:주인공과관계R00~15:호감-100~100:감정EMO01~10:현재목표(짧게):비중A/B/C:성향AL_LG/NG/CG/LN/TN/CN/LE/NE/CE
  (성격 칸(MBTI·에니어-트라우마·성향)은 과거 전체가 압축된 '지금'의 성격이다. 사건으로 성격이 바뀌면 NC 기록과 함께 이 칸들을 직접 고쳐 써서, 과거를 다시 읽지 않아도 현재 성격만으로 행동이 결정되게 한다. 예: 배신당한 2w1 → 6w5-T02, AL_NG→AL_TN)
  (비중 A=주연(플롯 핵심·반복 등장) B=조연 C=단역(일회성 행인·병사 등). C는 N 행 하나만, 성격 칸은 비워도 됨. VL·Q·NC는 A/B만. 플롯상 비중이 커지면 C→B→A로 승격)
F:ID:세력명:FAC01~05:평판-100~100:ATT_NEU/ATT_ALY/ATT_WNT
FR:세력ID:세력ID:ALY/WAR/TRD/VAS/RIV/NEU/HID/TRC:관계수치-100~100
NR:인물ID:인물ID:R00~15:호감-100~100   (주인공 제외 인물 간 관계)
NC:인물ID:일차:항목(성격/호감/감정/목표/충성/신분 등):이전>이후:원인사건ID   (인물에게 의미 있는 변화가 생길 때마다 추가)
FS:ID:복선내용:PLANT/HINT/REVEAL:관련ID   (암시·떡밥을 발견하면 PLANT, 다시 언급되면 HINT, 밝혀지면 REVEAL)
SC:ID:비밀내용:아는자ID(a+b)
TM:일차:DAWN/DY/DUSK/NT   (시간이 흐르면 갱신)
PG:단계1~5:진척%:다음 목표   (AI 전체 플롯 대비 현재 위치)
ME:항목:값   (주인공의 칭호·평판·소문·약점·소지 비밀 등)
VL:인물ID:가치 우선순위(V01생존 V02가족 V03명예 V04사랑 V05돈 V06권력 V07자유 V08신앙 V09복수 V10지식 V11의리 V12정의 V13쾌락 V14안정, '>'로 2~4개):신념·말버릇(15자 이내)
  (주요 인물이 처음 등장하면 기록. 사건으로 판단 기준이 바뀌면 새 순위로 다시 출력하고 NC:인물:일차:가치:이전>이후:원인 도 남긴다)
Q:인물ID:일차:대사 원문(':' 금지, 60자 이내):의미(약속/고백/협박/유언/맹세/거짓말 등)
  (이후 이야기에서 다시 회수될 결정적 대사만. 평범한 대사 금지, 한 턴 0~1개)
MO:K번호:장면 한 줄(코드로 표현 못 하는 의미 있는 순간, 40자 이내):관련ID(a+b):중요도1~3
  (작은 호의·상처·비밀스러운 행동 등 수치로 안 담기는 것. 3은 결말까지 영향. 한 턴 0~1개)
SS:현재 장면 요약   (매 턴 반드시 1줄, 80자 이내. 장소·누가·무엇을·긴장 포인트)
PL:ID:예정 서사(앞으로 일어날 사건·떡밥, 짧게):성립 조건 대상ID(a+b, 이 대상이 살아있거나 유지돼야 성립):영향받는 인물ID(a+b):WAIT/BROKEN/ALT/DONE:벌어질 일차(시간이 정해진 일이면 숫자, 아니면 비움)
  (세계는 주인공을 기다리지 않는다. 납치·습격·의식처럼 때가 정해진 일은 일차를 적는다. 그날이 지나도 막지 못하면 화면 밖에서 실현된다)
  (AI 전체 플롯과 세계 흐름상 앞으로 일어날 일은 PL로 3~6개 유지. 실현되면 DONE. 주인공 행동으로 조건이 깨지면 BROKEN으로 바꾸고 그 여파를 아래 규칙대로 기록)
연쇄 규칙: 주인공의 행동이 누군가의 운명·세력·예정 서사를 바꾸면 영향받는 모든 인물(N/NC: 감정·호감·목표·신분), 세력(F/FR), 대체 서사(PL 새 ID, ALT 또는 WAIT)까지 같은 턴에 모두 갱신한다. 결말 플롯은 어떤 경우에도 유지되도록 대체 서사를 짠다.
H:연대기 토큰   (매 턴 반드시 1~3줄. 일어난 일을 시간순 토큰으로 압축. 공백 없이 붙여도 됨)
  D3d 시간(일차+a새벽/d낮/e저녁/n밤) @L2 장소 +N5 등장·만남 -N5 떠남·헤어짐 xN5 사망 xF3 세력 궤멸 xP7 예정 사건 무산 P4 관련 사건
  E9!s 사건유형번호(EVT)+결과(v승리 d패배 k살해 s구출 c완료 f실패 r도주 t합의 b배신)
  N5h+30 호감 N5e8 감정(EMO) N5r5 관계(R) N5t2 트라우마(T) N5l+10 신뢰
  F2~F3w 세력관계(a동맹 w전쟁 t교역 v종속 r경쟁 n중립 h비밀협력 c휴전) F2p-10 세력평판
  $I3+1 아이템 획득/소실 ?S2 복선심음 ?S2h 암시 ?S2r 회수 Mf+5 주인공 명성 Mk3 주인공이 비밀X3를 알게 됨
  예) D3d@L2+N5E9!sN5h+30N5e8N5r5-N5  = 3일차 낮 숲길에서 리아를 만나 구출 성공, 호감+30 애정 친구, 헤어짐
ID 규칙: 신규 대상은 반드시 접두어+번호 ID를 쓴다 — 인물 N, 장소 L, 세력 F, 사건 P, 아이템 I, 복선 S(FS의 ID), 비밀 X(SC의 ID), 기억 K(MO의 ID). 연대기 토큰에서 참조하려면 같은 턴에 해당 행(N/L/F/P/FS/SC)도 함께 출력한다.
기본 사전에 없는 새 트라우마/환경/사건유형/상태이상/감정이 필요하면 새 코드를 만들고 DICT:코드:뜻 을 출력한다.`;

let DQ = Promise.resolve();
// 데이터 AI용 DB: 보관만 하는 과거 이력은 빼고 최근 것만 (인물 변화 1건 · 핵심 대사 2개)
function dbForData() {
  const c = {};
  return [...G.db].reverse().filter(r => !['NC', 'Q'].includes(r[0]) || (c[r[0] + r[1]] = (c[r[0] + r[1]] || 0) + 1) <= (r[0] === 'NC' ? 1 : 2)).reverse().map(r => r.join(':')).join('\n') || '(비어 있음)';
}
async function dataPass(raw, ctx) {
  const turn = G.turn;
  const text = String(raw || '').replace(/<d>[\s\S]*?<\/d>|<fx[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();
  if (!text) return;
  const db = dbForData(), due = DICT.due();
  const dict = Object.entries(G.dict).map(([k, v]) => k + '=' + v).join(', ') || '없음';
  const out = await callOR([
    { role: 'system', content: DATA_SYS },
    { role: 'user', content: `[장르] ${GENRES[ctx.genre]?.name}\n[AI 전체 플롯]\n${G.plot?.ai || '(없음)'}\n[결말 플롯] ${G.plot?.ending || '(없음)'}\n[다음 신규 ID] ${DICT.nextIds()}\n[최근 연대기]\n${(G.ledger || []).slice(-5).join('\n') || '(없음)'}\n[현재 DB]\n${db}\n${due.length ? `[기한 도래 예정 서사] ${due.map(r => r[1] + ' ' + r[2]).join(' / ')} — 이번 장면에서 주인공이 막지 않았다면 화면 밖에서 실현된 것으로 DONE 처리하고, 그 결과(P·N·F·NC·H)와 주인공이 듣게 될 소문 SS를 기록하라. 막았다면 BROKEN.\n` : ''}[추가 사전] ${dict}\n[주인공 행동] ${ctx.action || '(지켜봄)'}\n[새로 일어난 사건]\n${text}` }
  ], { stream: false, max: 900, model: CFG.dataModel });
  if (G.turn < turn) return; // 그 사이 되돌리기됨
  const n = applyDataOut(out);
  if (n) { toast(`📚 데이터 AI: DB ${n}건 갱신`); autosave(); }
  await rippleCheck(turn);
  if ((G.chronicle || '').length > 700) await compressChronicle();
}

function applyDataOut(out) {
  const lines = String(out || '').split('\n').map(l => l.replace(/^[-*\s`]+|[`\s]+$/g, ''));
  const codes = lines.filter(l => /^(L|P|N|F|FR|NR|NC|FS|SC|PL|TM|PG|SS|ME|VL|Q|MO|DICT):/.test(l));
  codes.forEach(applyCode);
  const hs = lines.filter(l => /^H:/.test(l)).map(l => l.slice(2).trim()).filter(Boolean);
  if (hs.length) G.ledger = [...(G.ledger || []), ...hs];
  // 인물별 마지막 만남 일차 (기억 바램 계산용)
  G.met = G.met || {};
  hs.forEach(h => { const d = +((/D(\d+)/.exec(h) || [])[1] || (G.db.find(r => r[0] === 'TM') || [])[1] || 0); (h.match(/N\d+/g) || []).forEach(id => { G.met[id] = Math.max(G.met[id] || 0, d); }); });
  return codes.length + hs.length;
}

/* ---------- 연쇄 반영: 예정 서사가 무너지면 즉시 여파를 코드화 + AI 전체 플롯 재설계 ---------- */
async function rippleCheck(turn) {
  const broke = DICT.ripple();
  if (!broke.length) return;
  const db = dbForData();
  try {
    const out = await callOR([
      { role: 'system', content: DATA_SYS },
      { role: 'user', content: `[연쇄 반영 요청]\n주인공의 행동으로 아래 예정 서사가 성립 불가능해졌다(BROKEN).\n${broke.map(r => r.join(':') + '  = ' + DICT.decode(r)).join('\n')}\n\n이 붕괴의 여파를 코드로 모두 기록하라: 영향받는 인물의 N/NC(감정·호감·목표·신분·주인공을 보는 시선), 관련 세력 F/FR, 그 자리를 채울 대체 서사 PL(새 ID, WAIT), 필요하면 PG와 H 1줄. 결말 플롯은 유지.\n[결말 플롯] ${G.plot?.ending || '(없음)'}\n[AI 전체 플롯]\n${G.plot?.ai || '(없음)'}\n[다음 신규 ID] ${DICT.nextIds()}\n[현재 DB]\n${db}` }
    ], { stream: false, max: 900, model: CFG.dataModel });
    if (G.turn < turn) return;
    applyDataOut(out); renderHUD(); autosave();
  } catch (e) { toast('⚠ 연쇄 반영 실패: ' + e.message); }
  // 작가가 직접 고친 플롯이 아니면 현재 상황 기준으로 전체 플롯 재설계
  if (G.plot?.aiAuto && typeof makePlot === 'function') makePlot(broke.map(r => r[2]).join(' / '));
}

async function compressChronicle() {
  const out = await callOR([
    { role: 'system', content: '너는 소설 연대기 편집자다. 주어진 과거 기록을 시간순 핵심 사건·인물 운명 위주로 400자 이내 한국어 요약 한 단락으로 압축하라. 요약문만 출력.' },
    { role: 'user', content: G.chronicle }
  ], { stream: false, max: 400, model: CFG.dataModel });
  if (out.trim()) { G.chronicle = out.trim(); autosave(); }
}

/* ---------- 설정 패널 ---------- */
/* ---------- OpenRouter 실제 모델 목록 · 없는 모델 자동 교체 ---------- */
let LIVE = LS.get('orModels', null);
const pickModel = (ids, cur, tests) => {
  if (ids.includes(cur)) return cur;
  for (const t of tests) { const m = ids.find(id => t.test(id)); if (m) return m; }
  return cur;
};
async function loadModels(force) {
  if (LIVE && !force && Date.now() - LIVE.t < 6 * 3600e3) return fixModels();
  try {
    const j = await (await fetch('https://openrouter.ai/api/v1/models')).json();
    const ids = (j.data || []).map(m => m.id);
    if (ids.length) { LIVE = { t: Date.now(), ids }; LS.set('orModels', LIVE); }
  } catch {}
  fixModels();
}
function fixModels() {
  if (!LIVE?.ids?.length) return;
  const ids = LIVE.ids, old = [CFG.model, CFG.dataModel];
  CFG.model = pickModel(ids, CFG.model, [/^deepseek\/deepseek-v4-flash/, /^deepseek\/deepseek-chat/, /^deepseek\/deepseek-v\d/, /^deepseek\//, /^nousresearch\/hermes-\d.*70b/, /^nousresearch\/hermes/, /^mistralai\/mistral-large/]);
  CFG.dataModel = pickModel(ids, AUTO_DATA && CFG.dataModel === 'google/gemini-2.5-flash' ? '' : CFG.dataModel, [/^google\/gemini-[\d.]+-flash$/, /^google\/gemini-[\d.]+-flash(?!.*(image|lite|tts))/, /^google\/gemini/]);
  if (old[0] !== CFG.model || old[1] !== CFG.dataModel) {
    saveCfg();
    toast(`없는 모델 자동 교체 → ${CFG.model} / ${CFG.dataModel}`);
    if (!$('panel').hidden && $('panel').dataset.name === 'api') openPanel('api');
  }
}
const modelOpts = () => (LIVE?.ids || MODELS).filter(id => /hermes|mistral|claude|gemini|gpt|llama|qwen|deepseek|grok/i.test(id));

PANELS.api = ['⚙ 설정 · 세이브', () => {
  const sv = Object.entries(allSaves()).sort((a, b) => b[1].updated - a[1].updated);
  return `
  <div class="row-btns"><button class="hbtn" data-a="world">🌍 세계관 만들기</button><button class="hbtn" data-a="plot">📜 플롯 설정</button></div>
  <form id="apiForm" class="cfg">
    <label>OpenRouter API 키<input class="panel-input" name="key" type="password" value="${esc(CFG.key)}" placeholder="sk-or-..." autocomplete="off"></label>
    <label>이야기 AI 모델<input class="panel-input" name="model" list="models" value="${esc(CFG.model)}"></label>
    <label>데이터 AI 모델 (코드화·요약 전담)<input class="panel-input" name="dataModel" list="models" value="${esc(CFG.dataModel)}"></label>
    <datalist id="models">${modelOpts().map(m => `<option value="${esc(m)}">`).join('')}</datalist>
    <p class="muted">${LIVE ? `OpenRouter 모델 ${LIVE.ids.length}개 확인됨 — 칸을 비우고 누르면 목록이 뜹니다` : '모델 목록 불러오는 중…'}</p>
    <label>이야기 AI에 보낼 기억 예산 <select class="panel-input" name="budget">${[[2000, '절약 (약 1.5천 토큰)'], [3000, '기본 (약 2천 토큰, 권장)'], [5000, '넉넉 (약 3.5천 토큰)'], [8000, '최대 (약 5.5천 토큰)']].map(([v, t]) => `<option value="${v}" ${+CFG.budget === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>세이브 슬롯 이름<input class="panel-input" name="slot" value="${esc(CFG.slot)}"></label>
    <label class="row"><input type="checkbox" name="autosave" ${CFG.autosave ? 'checked' : ''}> 매 턴 자동 저장</label>
    <h4>선택 연출 (기본 꺼짐)</h4>
    <label class="row"><input type="checkbox" name="amb" ${CFG.amb ? 'checked' : ''}> 환경음 — 장소·날씨에 맞춘 비/바람/동굴/군중/물속 소리</label>
    <label class="row"><input type="checkbox" name="vib" ${CFG.vib ? 'checked' : ''}> 진동 — 피격·연타·심장박동·접근</label>
    <label class="row"><input type="checkbox" name="locTitle" ${CFG.locTitle ? 'checked' : ''}> 장소 표시 — 새 장소 진입 시 이름이 잠깐 떠오름</label>
    <label class="row"><input type="checkbox" name="approach" ${CFG.approach ? 'checked' : ''}> 접근 긴장 — 적대 대상이 다가오면 화면이 조여옴</label>
    <button class="hbtn">설정 저장</button>
  </form>
  <h4>세이브 (이 기기에 저장)</h4>
  <div class="row-btns">
    <button class="hbtn" data-a="save">💾 지금 저장</button>
    <button class="hbtn" data-a="backup">파일로 백업</button>
    <label class="hbtn">파일에서 복원<input type="file" id="restoreIn" accept=".json,application/json" hidden></label>
  </div>
  <ul class="list">${sv.length ? sv.map(([k, v]) => `<li>${icon('scroll')}<b>${esc(k)}</b><span><button class="hbtn" data-a="load" data-slot="${esc(k)}">불러오기</button> <button class="del" data-a="del" data-slot="${esc(k)}" aria-label="삭제">✕</button></span><small>${esc(GENRES[v.genre]?.name || v.genre)} · ${v.log.length}줄 · ${new Date(v.updated).toLocaleString()}</small></li>`).join('') : '<li>세이브 없음</li>'}</ul>
  <p class="muted">키와 세이브는 이 기기 브라우저에만 저장됩니다. 다른 기기로 옮길 땐 파일 백업 → 복원.</p>`;
}];

$('panBody').addEventListener('submit', e => {
  if (e.target.id !== 'apiForm') return;
  e.preventDefault();
  const f = new FormData(e.target);
  Object.assign(CFG, { key: f.get('key').trim(), model: f.get('model').trim() || MODELS[0], dataModel: f.get('dataModel').trim(), slot: f.get('slot').trim() || 'slot1', autosave: !!f.get('autosave'), amb: !!f.get('amb'), vib: !!f.get('vib'), locTitle: !!f.get('locTitle'), approach: !!f.get('approach'), budget: +f.get('budget') || 3000 });
  renderView();
  saveCfg(); SFX.ding();
  const bad = LIVE ? [CFG.model, CFG.dataModel].filter(m => m && !LIVE.ids.includes(m)) : [];
  toast(bad.length ? `⚠ OpenRouter에 없는 모델: ${bad.join(', ')}` : '설정 저장됨');
});
$('panBody').addEventListener('change', e => { if (e.target.id === 'restoreIn' && e.target.files[0]) restoreFile(e.target.files[0]); });
$('panBody').addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  try {
    const a = b.dataset.a;
    if (a === 'save') { if (!G.genre || !G.log.length) return toast('저장할 진행이 없습니다'); saveSlot(); openPanel('api'); }
    if (a === 'backup') backupFile();
    if (a === 'world' || a === 'plot') openPanel(a);
    if (a === 'load') { loadSlot(b.dataset.slot); closePanel(); }
    if (a === 'del' && confirm(`${b.dataset.slot} 세이브를 삭제할까요?`)) { deleteSlot(b.dataset.slot); openPanel('api'); }
  } catch (err) { toast('⚠ ' + err.message); }
});

document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
  SFX.click();
  if (b.dataset.act === 'undo') undo();
  if (b.dataset.act === 'export') exportTxt();
  if (b.dataset.act === 'api') openPanel('api');
}));

// 화면에 확정된 줄까지 자동 저장 (터치·선택 직후)
['story', 'choices', 'popOpts'].forEach(id => $(id).addEventListener('click', () => setTimeout(autosave, 50)));

loadModels();
