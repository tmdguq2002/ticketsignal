// Pure page renderers shared by private and read-only demo handlers.
const banner='<div class="demo-banner" role="note">체험 모드 · 가상의 인물 ‘윤서’의 샘플 일기입니다. 저장·AI 대화는 꺼져 있어요. <a href="/">티켓시그널 홈</a></div>';

export function diaryHtml({demo=false}={}){
 return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>일기 · 티켓시그널</title><link rel="stylesheet" href="/diary-book.css?v=1"></head><body data-base="${demo ? '/diary/demo' : '/diary'}"${demo ? ' data-demo' : ''}>${demo ? banner : ''}
<div class="wrap">
<header class="topbar"><div class="brand"><small>MY PERSONAL JOURNAL</small><strong>나의 하루, 한 페이지</strong></div>
<nav class="daynav" aria-label="날짜 이동"><button class="icon" id="prev" type="button" aria-label="전날">‹</button><button class="current" id="current" type="button" aria-label="날짜 직접 고르기">—</button><button class="icon" id="next" type="button" aria-label="다음 날">›</button><button id="go-today" type="button" hidden>오늘</button><input type="date" id="date" class="sr" aria-label="페이지 날짜" tabindex="-1"></nav>
<div class="toplinks"><a href="${demo ? '/diary/demo' : '/diary'}/smallville">스몰빌</a><a href="${demo ? '/diary/demo' : '/diary'}/graph">노트 우주</a>${demo ? '' : '<a href="https://kwon-mini-server.tailfefd8b.ts.net:8443/" target="_blank" rel="noopener" title="Tailscale 필요">옵시디언</a><form method="post" action="/admin"><input type="hidden" name="action" value="logout"><button>로그아웃</button></form>'}</div></header>
<section class="strip" aria-label="이번 달 기록"><div class="strip-meta"><strong id="strip-month">—</strong><span id="strip-count">—</span></div><div class="cells" id="cells"></div><div class="streak"><strong id="streak">0일</strong><span>연속 기록</span></div></section>
<div class="tabs" role="tablist" aria-label="화면 전환"><button role="tab" id="tab-chat" aria-selected="true" aria-controls="left-page" type="button">대화</button><button role="tab" id="tab-page" aria-selected="false" aria-controls="right-page" type="button">오늘의 페이지 <span class="dot" id="tab-dot" hidden></span></button></div>
<main class="spread" id="spread" data-tab="chat">
<section class="page left" id="left-page" aria-labelledby="chat-heading"><div class="page-head"><span class="page-label">01 · DEAR DIARY</span></div><h2 id="chat-heading">어떤 하루를 보냈나요?</h2><p class="page-sub">이야기하면 오른쪽 페이지에 초안이 채워져요. 언제든 직접 고쳐 써도 됩니다.</p>
<div class="start" id="intro"><p class="prompt">작은 일도 좋아요. 오늘 마음에 남은 장면 하나부터 시작해 볼까요?</p><div class="context-peek"><strong>질문을 만들 때 참고하는 것</strong><ul><li>이날 일기와 최근 7일 일기</li><li>이날의 git 커밋 제목 · CLI 세션 제목</li></ul></div><div class="start-actions"><button class="btn primary" id="start" type="button">이야기 시작하기</button><button class="btn" type="button" data-manual>직접 쓰기 →</button></div></div>
<div class="chat" id="conversation" hidden><div class="log" id="log" role="log" aria-live="polite"></div><div class="composer"><label for="input" class="sr">답변이나 궁금한 점</label><textarea id="input" placeholder="오늘 마음에 남은 순간을 들려주세요…"></textarea><div class="composer-row"><span class="hint"><kbd>Ctrl</kbd>+<kbd>Enter</kbd> 보내기</span><span class="count" id="input-count"></span><span class="spacer"></span><button class="btn ai small" id="draft" type="button">✦ 페이지로 정리</button><button class="btn primary small" id="send" type="button">보내기</button></div></div></div>
<div class="status-row"><p class="status" id="chat-status" role="status"></p><button class="btn small" id="retry" type="button" hidden>다시 시도</button></div>
${demo ? '<details class="privacy"><summary>샘플 대화 안내</summary><p>보이는 대화는 미리 작성한 가상의 예시입니다. 체험 모드에서는 AI를 호출하거나 정보를 전송하지 않습니다.</p></details>' : '<details class="privacy"><summary>대화에 활용되는 정보</summary><p>시작하면 답변, 이날 일기와 최근 7일 일기, 이날의 git 커밋 제목과 CLI 세션 제목이 Claude(Anthropic)로 전송되어 질문을 만듭니다. 코드 변경 내용과 세션 본문은 보내지 않아요.</p></details>'}</section>
<section class="page right" id="right-page" aria-labelledby="page-heading"><div class="dateline"><span class="num" id="day-number">—</span><div class="meta"><div id="date-month">MY JOURNAL</div><div id="date-weekday">오늘의 기록</div></div></div><h2 id="page-heading" class="sr">오늘의 페이지</h2>
<div class="page-state"><span class="pill empty" id="page-pill">빈 페이지</span><span id="page-hint">불러오는 중…</span></div>
<div class="tags" id="tags" aria-label="태그"><input class="tag-input" id="tag-input" placeholder="+ 태그 (Enter)" aria-label="태그 추가" autocomplete="off"></div>
<div class="sections" id="sections"></div>
<div class="savebar" id="savebar" hidden><div class="progress"><div id="save-text" role="status">저장되지 않은 변경</div><div class="bar" id="save-bar-wrap" hidden><i id="save-bar"></i></div></div><button class="btn ghost small" id="discard" type="button">되돌리기</button><button class="btn primary small" id="save" type="button">Obsidian에 저장</button></div></section>
</main>
<section class="archive" aria-labelledby="archive-heading"><div class="archive-head"><div><span class="page-label">THE ARCHIVE</span><h2 id="archive-heading">차곡차곡 쌓인 날들</h2></div><div class="search"><input type="search" id="q" placeholder="요약·날짜 검색" aria-label="지난 일기 검색"></div></div><div id="archive"></div></section>
<footer class="footer">One day, one page.</footer></div>
<dialog id="reader" aria-labelledby="reader-title"><div class="reader" id="reader-body"></div></dialog><div class="toast" id="toast" role="status"></div>
<script type="module" src="/diary-book.mjs?v=1"></script></body></html>`;
}

export function graphHtml({demo=false}={}){
 return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>노트 우주 · 티켓시그널</title><style>
:root{color-scheme:dark;--bg:#07060f;--panel:#15131f;--ink:#eeecf6;--muted:#a9a4bb;--line:#363247;--accent:#a893f5;--tag:#f2c572}
*{box-sizing:border-box}html,body{height:100%}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.7 system-ui,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;overflow:hidden}
#sky{position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}#sky.grabbing{cursor:grabbing}#sky.over{cursor:pointer}
.top{position:fixed;top:0;left:0;right:0;display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;padding:14px 16px;pointer-events:none}.top>*{pointer-events:auto}h1{font-size:20px;margin:0}a{color:var(--accent)}.muted{color:var(--muted);font-size:14px}
.legend{position:fixed;left:16px;bottom:14px;display:flex;gap:14px;flex-wrap:wrap;font-size:13px;color:var(--muted);pointer-events:none}.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}
#list-box{position:fixed;left:16px;top:58px;max-width:min(300px,calc(100vw - 32px));max-height:calc(100vh - 120px);overflow:auto;background:color-mix(in srgb,var(--panel) 88%,transparent);border:1px solid var(--line);border-radius:10px;padding:4px 12px;font-size:14px}#list-box summary{cursor:pointer;padding:4px 0}
button{font:inherit;color:inherit;background:transparent;border:0;padding:4px 0;text-align:left;cursor:pointer}button:hover{color:var(--accent)}:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#list{list-style:none;margin:0;padding:0}
#panel{position:fixed;top:0;right:0;bottom:0;width:min(420px,100vw);background:var(--panel);border-left:1px solid var(--line);padding:18px 20px 32px;overflow:auto}#panel[hidden],[hidden]{display:none!important}
#panel h2{font-size:20px;margin:0;overflow-wrap:anywhere}.panel-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}#close{color:var(--muted);padding:0 6px;font-size:22px;line-height:1.2}
#content{overflow-wrap:anywhere}#content h3{font-size:18px;margin:20px 0 6px}#content h4,#content h5,#content h6{font-size:16px;margin:16px 0 4px}#content p{margin:6px 0}#content ul{padding-left:20px;margin:6px 0}#content li.task{list-style:none;margin-left:-20px}#content blockquote{margin:8px 0;padding-left:12px;border-left:3px solid var(--line);color:var(--muted)}#content pre,#content code{font:14px ui-monospace,Menlo,Consolas,monospace}#content pre{white-space:pre-wrap;background:#0d0b16;padding:10px;border-radius:8px}#content .wikilink{color:var(--accent);text-decoration:underline;padding:0}
.panel-links{display:flex;gap:14px;font-size:14px;margin-top:18px}
@media (max-width:700px){#panel{top:auto;left:0;width:100%;height:58vh;border-left:0;border-top:1px solid var(--line);border-radius:16px 16px 0 0}.legend{display:none}}
</style>${demo ? '<link rel="stylesheet" href="/diary-demo.css">' : ''}</head><body data-base="${demo ? '/diary/demo' : '/diary'}"${demo ? ' data-demo' : ''}>${demo ? banner : ''}<canvas id="sky" aria-label="노트 연결 그래프. 같은 내용은 노트 목록에서도 열 수 있습니다." role="img"></canvas>
<div class="top"><h1>노트 우주</h1><span class="muted" id="counts">불러오는 중…</span><a href="${demo ? '/diary/demo' : '/diary'}">일기로 돌아가기</a></div>
<details id="list-box"><summary>노트 목록</summary><ul id="list"></ul></details>
<div class="legend"><span><span class="dot" style="background:var(--accent)"></span>노트</span><span><span class="dot" style="background:var(--tag)"></span>태그</span></div>
<aside id="panel" aria-labelledby="panel-title" hidden><div class="panel-head"><h2 id="panel-title" tabindex="-1"></h2><button id="close" type="button" aria-label="닫기">×</button></div><div id="content"></div><div class="panel-links" id="panel-links"></div></aside>
<script type="module" src="/diary-graph.mjs?v=1"></script></body></html>`;
}

export function smallvilleHtml({demo=false}={}){
 return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>스몰빌 · 티켓시그널</title><link rel="stylesheet" href="/smallville.css?v=1"></head><body data-base="${demo ? '/diary/demo' : '/diary'}"${demo ? ' data-demo' : ''}>${demo ? banner : ''}
<canvas id="town" role="img" aria-label="일기로 만든 픽셀 마을. 같은 내용은 오른쪽 장면 목록에서도 볼 수 있습니다."></canvas>
<header class="bar"><div class="title"><h1>스몰빌</h1><span class="muted" id="status">마을을 불러오는 중…</span></div>
<nav class="days" aria-label="날짜"><button id="prev" type="button" aria-label="전날">‹</button><select id="day" aria-label="날짜 고르기"></select><button id="next" type="button" aria-label="다음 날">›</button></nav>
<div class="clock"><span id="clock">07:00</span><button id="play" type="button" aria-label="일시정지">❚❚</button><button id="speed" type="button" aria-label="재생 속도">1×</button><button id="restart" type="button" aria-label="처음부터">↺</button></div>
<a class="back" href="${demo ? '/diary/demo' : '/diary'}">일기로 돌아가기</a></header>
<div class="building" id="building" hidden></div>
<aside class="side" id="side"><button class="fold" id="fold" type="button" aria-expanded="true">장면 목록</button><div class="side-body" id="side-body"><p class="summary" id="summary"></p><div id="news"></div><h2>오늘의 장면</h2><ol class="scenes" id="scenes"></ol><details><summary>주민 <span id="people-count"></span></summary><ul class="people" id="people"></ul></details><details class="privacy"><summary>마을은 어떻게 생기나요?</summary><p>${demo ? '체험 모드의 마을은 미리 만들어 둔 결과입니다(AI 호출 없음)' : '일기를 저장하면 다음에 이 페이지를 열 때 그날 일기(태그와 다섯 섹션)가 Claude(Anthropic)로 전송되어 장소, 주민, 장면이 만들어집니다. 처음 나온 장소는 새 건물로, 처음 나온 사람은 마을로 걸어 들어오는 새 주민으로 생깁니다. 일기를 고치면 그날 장면만 다시 만듭니다.'}</p></details></div></aside>
<div class="card" id="card" hidden><button class="close" id="close" type="button" aria-label="닫기">×</button><div id="card-body"></div></div>
<script type="module" src="/smallville.mjs?v=1"></script></body></html>`;
}
