/* i18n.js — 「고문서 한 장」 KO/EN UI 전환
 *
 *   원칙: UI 크롬(안내·제목·버튼·설명)만 바꿉니다.
 *   고문서 원문·한자 제목·판독·번역·해제 값은 어떤 언어에서도 원문 그대로 둡니다.
 *   그래서 사전에는 화면 문구만 들어 있고, 문서 데이터는 건드리지 않습니다.
 *
 *   window.ATI18N
 *     set('ko'|'en')   언어 전환 (localStorage 'at-lang' · 주소 ?lang= 에 기억)
 *     get()            현재 언어
 *     toggle()         ko ⇄ en
 *     apply()          현재 언어를 다시 적용
 *     count()          사전 항목 수
 */
(function () {
  'use strict';
  var KEY = 'at-lang';
  var DICT = {
"「A4 1장 브리핑」은 지금 읽는 문서(나란히 비교 중이면 두 문서)를 한 쪽으로 줄인 연구·체험 요약서입니다 — 브리핑 범위와 체험 조건, 핵심 수치, 문서 요약(원문·현대어 발췌), 빈칸(□) 추정 근거, 다시 여는 링크, KCI 인용이 담기고 인쇄·결재·공유에 바로 씁니다. UTF-8 BOM · 워드/한글 호환 · 서버 전송 0B이고, 화면 언어를 따라 한국어/영어 브리핑이 나옵니다.": "「A4 one-page brief」 compresses the document you are reading (both documents while comparing) onto <b>one sheet</b> — scope and session conditions, key figures, a document summary with original and modern-Korean excerpts, blank (□) evidence, links back in and the KCI citation, ready to print, sign off and share. <b>UTF-8 BOM · Word/Hangul compatible · 0 B sent to any server</b> — and the brief follows the screen language, <b>Korean or English</b>.",
"🖨 A4 1장 브리핑 (.doc)": "🖨 A4 one-page brief (.doc)",
"🖨 A4 브리핑": "🖨 A4 brief",
"문서 고르기로 건너뛰기": "Skip to choosing a document",
"🎯 심사위원 1분 투어": "🎯 1-minute judge tour",
"🤖 Opus 5.5 해설": "🤖 Opus 5.5 commentary",
"발표 허브": "Presentation hub",
"도슨트 전시관에서 726건 전체 보기 →": "See all 726 documents in the docent gallery →",
"도슨트 전시관에서 이 문서 보기 →": "Open this document in the docent gallery →",
"도슨트 전시관에서 이 편 보기 →": "Open this episode in the docent gallery →",
"이 전시": "This gallery",
"전시 웹페이지": "Gallery page",
"3D에서 보기": "View in 3D",
"한국어 해설로": "Korean commentary",
"빈칸 추론 퀴즈": "Lacuna quiz",
"빈칸 체험관": "Lacuna explorer",
"203편 3D 전시관": "3D gallery · 203 episodes",
"2026 비 마이 에이전트 · 「고문서 한 장」": "2026 Be My Agent · 「A Sheet of Old Documents」",
"1분 실전 체험실 한문을 몰라도 됩니다 — 문서 한 장을 고르면 원문·현대어·빈칸 복원 근거가 지금 운영 중인 MCP 서버에서 바로 내려오고, 끝에는 인쇄할 수 있는 해설 카드와 수업·전시 활동지(.doc)가 남습니다. 두 문서를 나란히 놓고 읽거나, 카드를 카톡용 JPEG로 줄여 보내거나, 해설을 소리로 들을 수도 있습니다.": "1-minute studio<small>No Classical Chinese needed — pick one document and its original text, modern Korean translation and the evidence behind each restored blank (□) come straight from the <b>live MCP server<\/b>. At the end you keep a printable commentary card and a <b>class &amp; exhibition worksheet (.doc)<\/b>. You can also read <b>two documents side by side<\/b>, shrink the card into a <b>KakaoTalk JPEG<\/b>, or listen to the commentary <b>out loud<\/b>.<\/small>",
"한문을 몰라도 됩니다 — 문서 한 장을 고르면 원문·현대어·빈칸 복원 근거가 지금 운영 중인 MCP 서버에서 바로 내려오고, 끝에는 인쇄할 수 있는 해설 카드와 수업·전시 활동지(.doc)가 남습니다. 두 문서를 나란히 놓고 읽거나, 카드를 카톡용 JPEG로 줄여 보내거나, 해설을 소리로 들을 수도 있습니다.": "No Classical Chinese needed — pick one document and its original text, modern Korean translation and the evidence behind each restored blank (□) come straight from the <b>live MCP server<\/b>. At the end you keep a printable commentary card and a <b>class &amp; exhibition worksheet (.doc)<\/b>. You can also read <b>two documents side by side<\/b>, shrink the card into a <b>KakaoTalk JPEG<\/b>, or listen to the commentary <b>out loud<\/b>.",
"조선시대 고문서는 대개 한문·초서·이두로 적혀 있어, 박물관에 걸린 유물로만 남습니다. 이 체험실은 판독·번역·해제가 붙은 문서 726건 가운데 여섯 장을 골라, 읽는 순서(원문 → 현대어 → 빈칸 근거 → 카드)를 그대로 따라가게 만들었습니다. 설치·가입·키가 없고, 화면의 모든 수치는 이 순간 서버가 돌려준 실제 응답입니다.": "Joseon-era documents are mostly written in <b>Classical Chinese, cursive script and idu<\/b>, so they survive only as objects behind museum glass. This studio takes six of the <b>726 documents<\/b> that carry a reading, translation and commentary, and walks you through the reading order (original → modern Korean → lacuna evidence → card). No install, no sign-up, no key — and every number on screen is a real response the server returned this second.",
"운영 엔드포인트 archive-tools.archives.ai.kr": "Live endpoint <b>archive-tools.archives.ai.kr<\/b>",
"도구 13종 · 읽기 전용": "Tools <b>13<\/b> · read-only",
"문서 726건 · 소장처 131곳": "Documents <b>726<\/b> · collections <b>131<\/b>",
"Opus 5.5 200편 전수 해설 · 교차검증 270건": "Opus 5.5 commentary on all <b>200<\/b> episodes · <b>270<\/b> cross-checks",
"빈칸 756자리 중 373자리 근거 제시": "Lacuna evidence for <b>373<\/b> of <b>756<\/b> blank slots",
"끝에 A4 카드 · PNG 1080×1350 · 카톡 JPEG · 활동지 .doc · QR": "At the end: <b>A4 card<\/b> · <b>PNG 1080×1350<\/b> · <b>KakaoTalk JPEG<\/b> · <b>worksheet .doc<\/b> · <b>QR<\/b>",
"두 문서 나란히 비교 · 해설 듣기(브라우저 내장)": "<b>Side-by-side<\/b> comparison · <b>listen<\/b> to the commentary (built into the browser)",
"🎯 심사위원 1분 투어 시작": "🎯 Start the 1-minute judge tour",
"3단계 · 1분 — ① 빈칸 추정 라이브(防禦 0.82 · 근거 코드) ② 두 문서 나란히 ③ 활동지 .doc · 카드뉴스 PNG 저장. 투어가 이 화면의 버튼을 대신 눌러 드리고, 서버 응답은 그때마다 화면에 남습니다. 주소 뒤에 ?tour=1을 붙여도 바로 열립니다.": "<b>3 steps · 1 minute<\/b> — ① live lacuna inference (防禦 0.82 · evidence codes) ② two documents side by side ③ save the .doc worksheet and the card-news PNG. The tour presses this screen's buttons for you and leaves each server response on screen. Add <code>?tour=1<\/code> to the address to open it directly.",
"고르기": "Choose",
"여섯 장 중 하나, 또는 낱말로 찾기": "One of six documents, or search by word",
"읽기": "Read",
"원문 · 현대어 번역 · 해제": "Original · modern Korean · commentary",
"빈칸 복원": "Restore blanks",
"□에 붙은 근거와 신뢰도": "Evidence and confidence behind each □",
"해설 카드": "Commentary card",
"인쇄 · PNG · JPEG · QR · 듣기": "Print · PNG · JPEG · QR · listen",
"나란히 비교두 문서를 한 화면에": "Side by side",
"두 문서를 한 화면에": "Two documents on one screen",
"🤖 Claude Opus 5.5 심층 해설 · 수업 발문": "🤖 Claude Opus 5.5 in-depth commentary · class questions",
"최고 성능 모델 claude-opus-5-5가 이 코퍼스 200편을 한 편씩 다시 읽고 쓴 3줄 심층 해설 · 수업·전시 발문 2개 · 대표 원문(漢字)과 현대어 1쌍입니다. 문서마다 □ 빈칸·코퍼스 교차 검증도 함께 붙였습니다. 서버 응답을 기다리지 않고 바로 뜨며, 편을 바꾸면 그 자리에서 바뀝니다.": "The strongest model, <b>claude-opus-5-5<\/b>, re-read all <b>200 episodes<\/b> one by one and wrote a <b>3-line commentary, two class and exhibition questions, and one pair of representative original text (漢字) and modern Korean<\/b>. Each document also carries a <b>□ lacuna and corpus cross-check<\/b>. It appears without waiting for the server, and changes the moment you switch episodes.",
"편 고르기": "Choose an episode",
"□ 이 문서의 빈칸·코퍼스 교차 검증 — Opus 5.5": "□ Lacuna and corpus cross-check for this document — Opus 5.5",
"① 고르기 — 어떤 고문서를 읽어 볼까요": "① Choose — which document shall we read?",
"아래 여섯 장은 서로 다른 삶의 자리입니다. 누르면 curation_item과 curation_lacuna를 동시에 호출해 2단계·3단계를 채웁니다.": "The six below are different corners of life. Pressing one calls <code>curation_item<\/code> and <code>curation_lacuna<\/code> together and fills steps 2 and 3.",
"대표 사례 3종 — 수업·전시에서 바로 쓰는 문서 (1클릭 전환)": "Three representative cases — documents you can use in class or an exhibition right away (one click)",
"낱말로 찾기": "Search by word",
"찾기": "Find",
"서버에 묻는 중…": "Asking the server…",
"② 읽기 — 원문과 현대어": "② Read — original and modern Korean",
"🤖 Opus 5.5 심층 해설 보기": "🤖 See the Opus 5.5 in-depth commentary",
"아직 고른 문서가 없습니다. 위에서 여섯 장 중 하나를 누르거나 낱말로 찾아보세요 — 고르는 순간 이 자리에 원문 이미지와 번역이 내려옵니다.": "No document chosen yet. Press one of the six above, or search by word — the moment you choose, the original image and translation arrive here.",
"③ 빈칸 복원 — □에 붙은 근거": "③ Restore blanks — the evidence behind each □",
"먹 얼룩과 마모로 읽지 못한 자리는 원문에서 지우지 않고 그대로 둡니다. 대신 후보 글자·신뢰도·근거 규칙·출처를 붙여 “미확정 참고용 가설”로 내려 줍니다. 사람이 원문 이미지를 보고 확정할 자리와, 기계가 넘겨도 되는 자리를 나누는 것이 이 도구의 목적입니다.": "Characters lost to ink stains and wear are <b>not erased from the original<\/b>; they stay as they are. Instead the tool attaches candidate characters, confidence, evidence rules and sources and delivers them as an “unconfirmed working hypothesis”. Its purpose is to separate what a person must confirm against the image from what a machine may pass over.",
"이 후보들을 먼저 직접 맞혀 보시려면 — ＋ 빈칸 추론 퀴즈 · 내가 먼저 맞혀 보기 →": "If you would rather guess these candidates yourself first — <a href=\"#quiz\">＋ Lacuna quiz · guess before the AI →<\/a>",
"＋ 빈칸 추론 퀴즈 · 내가 먼저 맞혀 보기 →": "＋ Lacuna quiz · guess before the AI →",
"문서를 고르면 그 문서의 □를 먼저 찾습니다. □가 없으면 “없다”고 그대로 알리고, 대표 빈칸 사례 두 건을 함께 보여 줍니다.": "Choosing a document first finds <b>its □<\/b>. If there is none, the screen says so, and shows two representative lacuna cases instead.",
"나란히 비교 — 두 문서를 한 화면에": "Side by side — two documents on one screen",
"지금 읽는 문서와 다른 문서 한 장을 좌우로 놓고 연대·유형·소장처·현대어·원문 인용·빈칸 추정을 같은 줄에서 대조합니다. 두 문서의 값이 같으면 흐리게, 다르면 금색으로 표시합니다. 주소창에 ?id=…&compare=…가 남아 그대로 복사해 보낼 수 있습니다.": "Place the document you are reading and <b>one other document<\/b> left and right, and compare date, type, collection, modern Korean, original quotation and lacuna inference on the same line. Equal values are dimmed; differences are marked in gold. The address bar keeps <code>?id=…&amp;compare=…<\/code> so you can copy and send it.",
"좌우 바꾸기": "Swap sides",
"비교 그만두기": "Stop comparing",
"「함께 읽을 문서 3선」이나 검색 결과에서 ⇄ 비교를 누르면 여기에 두 문서가 나란히 놓입니다.": "Press <b>⇄ compare<\/b> in “three documents to read together” or in the search results, and the two documents appear here side by side.",
"이어 읽기 — 함께 읽을 문서 3선": "Read on — three documents to read together",
"지금 읽는 문서와 같은 유형 · 같은 시대 · 같은 소장처의 문서를 운영 서버의 curation_search로 실시간으로 찾아 셋만 고릅니다. 누르면 그 문서로 바로 넘어가고, 카드도 새로 만들어집니다.": "This finds documents of the <b>same type · same period · same collection<\/b> through <code>curation_search<\/code> on the live server, and picks three. Press one to move to that document, with a new card.",
"문서를 고르면 함께 읽을 세 편이 여기에 채워집니다.": "Choose a document and <b>three companions<\/b> fill this space.",
"이 화면이 서버에 보내는 것": "What this screen sends to the server",
"가입·키·설치 없이 누구나 같은 응답을 받습니다. 서버는 stateless라 세션이 없고, 같은 요청에는 늘 같은 바이트로 답합니다.": "Anyone gets the same response — no sign-up, key or install. The server is stateless, and the same request always answers with the same bytes.",
"빌더·에이전트에 1분 만에 붙이기 — MCP 엔드포인트": "Connect a builder or an agent in one minute — MCP endpoint",
"주소 복사": "Copy address",
"Claude Desktop — 설정 → 커넥터 → 사용자 지정 커넥터 추가에 위 주소만 붙여 넣으면 끝. 인증·키가 없습니다.": "<b>Claude Desktop<\/b> — Settings → Connectors → Add custom connector, paste the address above. No authentication, no key.",
"Claude Code · 범용 HTTP — claude mcp add --transport http archive-tools https://archive-tools.archives.ai.kr/api/mcp": "<b>Claude Code · plain HTTP<\/b> — <code>claude mcp add --transport http archive-tools https://archive-tools.archives.ai.kr/api/mcp<\/code>",
"도구 13종 · 읽기 전용(쓰기·삭제 0) · 같은 요청에는 같은 바이트로 답합니다. 공식 주소가 막히면 예비 주소 archive-tools-mcp.vercel.app/api/mcp를 쓰세요.": "Tools <b>13 · read-only<\/b> (0 write, 0 delete) · the same request answers with the same bytes. If the official address is blocked, use the backup <code>archive-tools-mcp.vercel.app/api/mcp<\/code>.",
"④ 해설 카드 — A4 한 장": "④ Commentary card — one A4 sheet",
"전시 해설 카드이자 1쪽 교육 핸드아웃입니다. 서버가 준 문장만으로 만들고, 원문의 □는 그대로 둡니다.": "At once an exhibition commentary card and a one-page teaching handout. It is built only from sentences the server returned, and □ in the original stays as it is.",
"문서를 고르면여기에 카드가 만들어집니다.": "Choose a document<br>and the card is built here.",
"카드 이미지 저장 (PNG)": "Save the card image (PNG)",
"카톡 공유용 JPEG": "JPEG for KakaoTalk",
"인쇄 · PDF로 저장": "Print · save as PDF",
"활동지 저장 (.doc)": "Save worksheet (.doc)",
"50분 수업 지도안 (.doc)": "50-minute lesson plan (.doc)",
"❝ 인용 (KCI·BibTeX·RIS)": "❝ Cite (KCI · BibTeX · RIS)",
"📄 연구 메모 (.doc)": "📄 Research memo (.doc)",
"Markdown 복사": "Copy Markdown",
"「활동지 저장」은 지금 문서로 수업·전시 활동지 한 장을 만들어 내려받습니다 — 원문 · 빈칸 추정표 · 현대어 해설 · 생각해 볼 질문 2개가 한 파일에 담기고, 워드(Word)와 한글에서 열어 고쳐 쓸 수 있는 .doc 호환 HTML입니다(한글은 파일 → 불러오기에서 이 파일을 고르면 표·글자가 그대로 들어옵니다). 서버로 보내는 것은 없고, 파일 이름은 고문서한장_활동지_EP1421_20261204.doc처럼 붙습니다. 「50분 수업 지도안」은 같은 문서로 성취기준·학습 목표·50분 교수·학습 과정안(도입 5·전개 35·정리 10)·빈칸 추정 활동·어휘 풀이·발문과 모범 답안을 A4 .doc(WordprocessingML 2003 · UTF-8 BOM · 전송 0B)으로 묶습니다. 여러 편(또는 테마 코스)을 묶은 학급용 활동지·교사용 해설 정답지는 도슨트 전시관의 「📚 활동지」에서, 코스 10선 카드북·수업 지도안은 도슨트 전시관의 테마 코스에서 내려받습니다.": "“Save worksheet” builds a one-page class and exhibition worksheet from the current document — <b>original text, lacuna table, modern Korean commentary and two discussion questions<\/b> in one file, a <code>.doc<\/code>-compatible HTML you can <b>open and edit in Word or Hangul<\/b> (in Hangul, choose this file in File → Open and tables and text come in as they are). Nothing is sent to a server, and the file name looks like <code>고문서한장_활동지_EP1421_20261204.doc<\/code>. <b>“50-minute lesson plan”<\/b> bundles <b>achievement standards, learning goals, a 50-minute teaching and learning plan (5 intro · 35 development · 10 wrap-up), lacuna activities, vocabulary notes, questions and model answers<\/b> for the same document into one A4 <code>.doc<\/code> (WordprocessingML 2003 · UTF-8 BOM · 0 B sent). For <b>a class worksheet and teacher answer key covering several episodes (or a theme course)<\/b>, use the <a href=\"exhibit.html?ws=1\">“📚 worksheet” in the docent gallery<\/a>; for <b>the 10-course card book and lesson plans<\/b>, use <a href=\"exhibit.html\">the theme courses in the docent gallery<\/a>.",
"「❝ 인용」은 지금 문서를 KCI · BibTeX · RIS 세 형식으로 열어 참고문헌·각주로 복사하거나 .bib·.ris로 내려받습니다. 「📄 연구 메모」는 원문·판독·번역·해제·빈칸(□) 추정 근거·KCI 인용을 A4 .doc(UTF-8 BOM) 한 장으로 묶습니다 — 둘 다 이 브라우저 안에서만 만들어지고 서버로 보내는 내용은 없습니다.": "“❝ Cite” opens the current document in three formats — <b>KCI · BibTeX · RIS<\/b> — for copying into a bibliography or footnote, or downloads it as <code>.bib<\/code> or <code>.ris<\/code>. “📄 Research memo” bundles <b>original, reading, translation, commentary, evidence for each lacuna (□) and the KCI citation<\/b> into one A4 <code>.doc<\/code> (UTF-8 BOM). Both are built only inside this browser; nothing is sent to a server.",
"PNG는 1080×1350(카드뉴스 4:5) 한 장으로 브라우저 안에서만 그려 내려받습니다 — 서버로 보내는 것 없고, 카드 아래 QR을 찍으면 이 문서의 체험실 주소가 열립니다. JPEG는 같은 카드를 250KB 안팎으로 줄여 카톡·문자로 바로 보낼 수 있게 만듭니다.": "The PNG is drawn entirely in your browser as one <b>1080×1350<\/b> (4:5 card-news) image — nothing is sent to a server, and scanning the <b>QR<\/b> at the bottom opens this document's studio address. <b>JPEG<\/b> shrinks the same card to about <b>250 KB<\/b> so you can send it straight through KakaoTalk or a text message.",
"해설 듣기는 브라우저에 내장된 음성 합성(Web Speech API · ko-KR)을 씁니다 — 별도 서버·API 키가 없고, 이 페이지가 음성을 만들려고 무언가를 보내지 않습니다. 음성이 없는 환경에서는 버튼이 잠기고 인쇄·PDF를 안내합니다.": "Listen uses the browser's built-in speech synthesis (Web Speech API · ko-KR) — no extra server and no API key, and this page sends nothing to create the voice. Where no voice is available the button is locked and the screen points you to print or PDF.",
"＋ 빈칸 추론 퀴즈 — 내가 먼저 맞혀 보기": "＋ Lacuna quiz — guess it before the AI",
"고문서의 □ 자리에 들어갈 글자를 먼저 골라 보세요. 답을 내는 순간 운영 서버의 curation_lacuna(v1.7.0)가 같은 자리에 붙인 1순위 후보·신뢰도·10채널 근거(①~⑩)와 대조하고, 왜 그 글자인지 보여 줍니다. 여덟 문서 모두 실제 응답에서 가져왔고, 정답은 코드에 박아 두지 않고 퀴즈를 시작할 때 서버에 다시 물어 정합니다. 입력한 글자는 브라우저를 떠나지 않으며, 서버로 가는 것은 이 문서들의 ID뿐입니다. 여덟 문제를 마치면 이름을 적어 🎓 탐구 활동 수료증·요약서(.doc)를 바로 받을 수 있습니다 — 선택 문헌·맞힌 빈칸 수·문항별 근거 사유·다시 볼 문항·성찰 칸을 A4 2쪽으로 묶고, 파일은 이 브라우저 안에서만 만듭니다(서버 전송 0B).": "Guess the character that belongs in each <b>□ slot<\/b> of an old document. The moment you answer, the live <code>curation_lacuna<\/code> (v1.7.0) compares your answer with the <b>first-choice candidate, its confidence and the ten evidence channels (①~⑩)<\/b> it attached to that slot, and shows you why. All eight documents come from real responses, and <b>the answers are not baked into the code<\/b> — the quiz asks the server again when it starts. What you type never leaves the browser; only the document IDs go to the server. After eight questions you write your name and receive a <b>🎓 inquiry activity certificate and summary (.doc)<\/b> — chosen documents, blanks you got right, the evidence behind each question, questions to revisit and a reflection box on two A4 pages, built only inside this browser (0 B sent).",
"답하는 방식": "Answer mode",
"4지선다": "4 choices",
"직접 입력": "Type it",
"퀴즈 시작 — 8문제 · 약 3분": "Start the quiz — 8 questions · about 3 minutes",
"정답은 AI 1순위 후보입니다. 2순위 이하는 부분 정답으로 세고, 왜 점수가 낮은지 함께 보여 줍니다 — 이 자리의 후보는 확정이 아니라 근거를 붙인 가설이기 때문입니다.": "The answer is the <b>AI's first-choice candidate<\/b>. Second choices count as a <b>partial answer<\/b>, and the screen shows why the score is lower — the candidates here are not conclusions but <b>hypotheses with evidence<\/b>.",
"①관용구·서간 투식": "<b>①<\/b>Idiom · letter formula",
"②날짜·간지·관직·수량 정형": "<b>②<\/b>Date · cycle · office · quantity patterns",
"③경전·고전 인용": "<b>③<\/b>Classical quotation",
"④코퍼스 교차": "<b>④<\/b>Corpus cross-reference",
"⑤원문 이미지": "<b>⑤<\/b>Original image",
"⑥잔획·부수 단서": "<b>⑥<\/b>Residual strokes · radical clues",
"⑦문서 내부 대조": "<b>⑦<\/b>Comparison inside the document",
"⑧동일 편·문서 교차": "<b>⑧<\/b>Same episode · document cross-reference",
"⑨후보 없음 판정": "<b>⑨<\/b>No-candidate verdict",
"⑩국역·해제 대조": "<b>⑩<\/b>Translation · commentary comparison",
"퀴즈를 준비하고 있습니다.": "Preparing the quiz.",
"다음 문제 →": "Next question →",
"그만두기": "Stop",
"카드뉴스 PNG도 받기": "Get the card-news PNG too",
"다음 단계 →": "Next step →",
"건너뛰기": "Skip",
"빈칸(□) 추정 체험관": "Lacuna (□) explorer",
"도슨트 전시관 726건 · 인용·연구 메모": "Docent gallery · 726 documents · citation &amp; research memo",
"문서관 ↔ 영상관": "Document hall ↔ film hall",
"기획서 PDF": "Proposal PDF",
"MIT License · 참가 송창기": "MIT License · participant Song Chang-gi",
"© 2026 송창기 Song Chang-gi · archive-tools v1.0.0 · MCP 도구 13종 · 자료 출처 한국학중앙연구원 한국고문서자료관(이미지 재사용은 소장처 동의) · 최종 갱신 2026-12-06": "© 2026 Song Chang-gi 송창기 · archive-tools v1.0.0 · 13 MCP tools · source: Academy of Korean Studies, Korean Old Documents Archive (image reuse needs the holder's consent) · last updated 2026-12-06",
"도슨트 전시관 · 고문서 726건": "Docent gallery · 726 documents",
"📚 활동지": "📚 Worksheets",
"🎓 교사·학생 모드": "🎓 Teacher &amp; student mode",
"3D 전시관": "3D gallery",
"가상 전시관": "Virtual museum",
"1분 체험실": "1-minute studio",
"📊 코퍼스 분포": "📊 Corpus distribution",
"726건 고문서 — 시대 · 유형 · 소장처": "726 documents — period · type · collection",
"📄 연구 메모·발췌록(.doc)": "📄 Research memo &amp; excerpts (.doc)",
"문서마다 ☆를 누르면 여기에 모입니다 — 이 브라우저에만 저장되고 서버로 보내지 않습니다.": "Press <b>☆<\/b> on any document and it gathers here — stored only in this browser, never sent to a server.",
"비교표 · 요약서(.doc) 열기 →": "Open comparison · summary (.doc) →",
"🔍 어휘·한자 돋보기 1,256": "🔍 Glossary of terms &amp; Hanja",
"한문을 몰라도 1분이면 읽히는 전시입니다. 문서마다 세 문장 해설과 관람 포인트, 관람객에게 던지는 질문 하나가 붙어 있습니다. 혼인·세금·계약·유배처럼 내 일상의 말로 찾아보세요. 맨 위 📊 726건 분포 막대는 지금 화면에 걸린 필터(소장처·키워드·검색어)에 맞춰 시대·문서유형·소장처 비율을 다시 셉니다. 위의 🎓 교사·학생 모드를 켜면 편마다 학생 눈높이 설명 · 4지선다 퀴즈 · 교사 발문이 열리고, 왼쪽 소장처 131곳을 고르면 그 집안이 간직해 온 문서와 관람 포인트를 먼저 보여 줍니다. 왼쪽 🔍 어휘·한자 돋보기에서는 고문서 1,256개 어휘를 한글·漢字·뜻풀이로 한 번에 찾고, 그 자리에서 그 편의 1분 체험실로 갑니다. 위의 📚 활동지를 누르면 고른 편·테마 코스로 학생용 활동지와 교사용 해설·정답지 (.doc · A4 공문서형)를 그 자리에서 내려받고, 테마 코스를 열면 그 코스의 개요·수록 문서·1분 도슨트·학생용 퀴즈·교사용 발문을 한 파일로 묶은 📦 코스 수업 패키지(.doc)도 받을 수 있습니다. 같은 자리의 📖 10선 카드북·교사용 수업 지도안(.doc)은 코스 문서로 채운 카드 10장과 성취기준·학습 목표·50분 교수·학습 과정안(도입 5·전개 35·정리 10)·발문과 모범 답안·어휘 풀이·평가 루브릭을 A4 여러 쪽의 수업 지도안 한 파일로 묶습니다. 문서마다 ❝ 인용을 누르면 KCI · BibTeX · RIS 세 형식이 바로 열리고(복사·.bib·.ris, 외부 전송 0B), 위의 📄 연구 메모·발췌록(.doc)은 지금 화면이나 소장처·시대·테마 코스를 골라 판독문·번역·해제·빈칸(□) 근거와 KCI 인용·BibTeX 부록을 A4 한 파일로 묶어 내려줍니다. 문서마다 ☆를 눌러 관심 문헌을 ★ 즐겨찾기로 모으면(이 브라우저에만 저장 · 외부 전송 0), 위 ★ 즐겨찾기에서 연대·유형·소장처·해설을 한눈에 비교하고 즐겨찾기 요약서(.doc)로 내려받을 수 있습니다.": "An exhibition you can read in one minute without Classical Chinese. Every document carries a <b>three-sentence commentary<\/b>, an <b>exhibition point<\/b> and <b>one question<\/b> for visitors. Search with the words of your own daily life — marriage, tax, contracts, exile. The <b>📊 726-document distribution bars<\/b> at the top recount the period, type and collection for whatever filter is on screen (collection · keyword · query). Switch on <b>🎓 teacher &amp; student mode<\/b> and each episode opens a <b>student-level explanation, a 4-choice quiz and a teacher's question<\/b>; choose one of the <b>131 collections<\/b> on the left and you first see the documents that family kept and its <b>exhibition point<\/b>. The <b>🔍 glossary<\/b> on the left finds any of the <b>1,256 terms<\/b> by Hangul, 漢字 or meaning and takes you straight to that episode's <b>1-minute studio<\/b>. Press <b>📚 worksheet<\/b> to download a <b>student worksheet<\/b> and a <b>teacher's commentary and answer key<\/b> (<code>.doc<\/code> · A4 official-document style) for the chosen episode or theme course; open a <b>theme course<\/b> and you can also take a <b>📦 course lesson package (.doc)<\/b> that bundles its overview, documents, 1-minute docent, student quiz and teacher questions in one file. The <b>📖 10-course card book &amp; teacher lesson plan (.doc)<\/b> beside it gathers <b>ten cards<\/b> filled from course documents and a multi-page A4 <b>lesson plan<\/b> with achievement standards, learning goals, a 50-minute plan (5 · 35 · 10), questions and model answers, vocabulary notes and an assessment rubric. Pressing <b>❝ cite<\/b> on any document opens <b>KCI · BibTeX · RIS<\/b> at once (copy · <code>.bib<\/code> · <code>.ris<\/code>, 0 B sent); the <b>📄 research memo &amp; excerpts (.doc)<\/b> above bundles the <b>reading text, translation, commentary and lacuna (□) evidence<\/b> plus the <b>KCI citation and a BibTeX appendix<\/b> for the current screen, a collection, a period or a theme course into one A4 file. Press <b>☆<\/b> on documents to gather them into <b>★ favorites<\/b> (stored in this browser only · nothing sent); in <b>★ favorites<\/b> you can <b>compare<\/b> date, type, collection and commentary at a glance and download a <b>favorites summary (.doc)<\/b>.",
"❝ 인용 · 📄 연구 메모문서마다 ❝ 인용을 누르면 KCI · BibTeX · RIS 세 형식이 열립니다(복사·.bib·.ris 내려받기, 외부 전송 0B). 지금 화면의 726건이나 소장처·시대·테마 코스 묶음을 판독·번역·해제·빈칸 근거까지 담은 연구 메모(.doc)로 받을 수 있습니다.📄 연구 메모·발췌록(.doc)📚 BibTeX(.bib)": "Pressing <b>❝ cite<\/b> on any document opens KCI · BibTeX and RIS at once (copy, download <code>.bib<\/code>/<code>.ris<\/code>, 0 B sent). The <b>research memo (.doc)<\/b> bundles the <b>reading, translation, commentary and lacuna evidence<\/b> of the 726 documents on screen, or of a collection, period or theme course, into one A4 file.",
"해설은 Claude Opus 5.5가 빌더 v1.0 에이전트(archive-tools-7cf830)를 통해 curation_item·curation_episode·curation_search를 실제로 호출하며 쓴 초안입니다(문서 726건 · 편 200건 · 코스 20선 = 실호출 946건, 여기에 수업 패키지 200편 · 소장처 브리핑 131곳 · 어휘·제도 420건을 더해 4차 751호출, 실패 0). 판독·번역은 사람 대조 전 초안이며 훼손 글자(□)는 그대로 두었습니다.": "<b>Commentary<\/b> is a draft written by Claude Opus 5.5 through the builder v1.0 agent (<code>archive-tools-7cf830<\/code>), actually calling <code>curation_item<\/code>, <code>curation_episode<\/code> and <code>curation_search<\/code> (726 documents · 200 episodes · 20 courses = 946 live calls, plus 200 lesson packages, 131 collection briefings and 420 glossary entries, 4th round 751 calls, 0 failures). Readings and translations are pre-review drafts; damaged characters (□) are left as they are.",
"발표 허브 — 세 작품 전체": "<a href=\"index.html\">Presentation hub — all three works<\/a>",
"□ 추정 체험관 — curation_lacuna": "<a href=\"lacuna.html\">□ inference explorer — curation_lacuna<\/a>",
"크레딧 600,000원 활용 리포트": "<a href=\"credit-report.html\">600,000 KRW credit usage report<\/a>",
"1분 체험실 — 도구 13종": "<a href=\"studio.html\">1-minute studio — 13 tools<\/a>",
"GitHub 저장소 · MCP 소스": "<a href=\"https://github.com/changgi/archive-tools\">GitHub repository · MCP source<\/a>",
"고문서 이미지: 한국학중앙연구원 한국고문서자료관 소장·제공 — 다시 쓰려면 소장처의 동의가 필요하며, 문제가 있으면 내립니다.": "Document images: held and provided by the Academy of Korean Studies, Korean Old Documents Archive — reuse needs the holder's consent; anything problematic will be taken down.",
"코드 MIT License · 콘텐츠는 원 소장처 귀속 · 운영 엔드포인트 archive-tools-mcp.vercel.app/api/mcp": "Code MIT License · content belongs to the original holders · live endpoint <code>archive-tools-mcp.vercel.app/api/mcp<\/code>",
"© 2026 송창기 Song Chang-gi · archive-tools v1.0.0 · 엮은이 github.com/changgi · 최종 갱신 2026-12-06": "© 2026 Song Chang-gi 송창기 · archive-tools v1.0.0 · compiled by github.com/changgi · last updated 2026-12-06",
"고른 묶음의 판독문(□ 포함) · 번역 · 해제 · 빈칸(□) 추정 근거와 KCI 인용·BibTeX 부록을 A4 한 파일로 묶습니다. 워드·한글에서 바로 열어 고칠 수 있는 .doc(UTF-8 BOM)이고, 파일은 이 브라우저 안에서만 만들어 서버로 보내는 내용이 없습니다.": "Bundle the <b>reading text (□ included) · translation · commentary · evidence for each lacuna (□)<\/b> and the <b>KCI citation and BibTeX appendix<\/b> of the chosen set into one A4 file. It is a <code>.doc<\/code> (UTF-8 BOM) you can open and edit in Word or Hangul, built only inside this browser — <b>nothing is sent to a server<\/b>.",
"범위 — 지금 화면 · 소장처 · 시대 · 테마 코스": "Scope — current screen · collection · period · theme course",
"📄 연구 메모 내려받기 (.doc)": "📄 Download the research memo (.doc)",
"📚 이 묶음 BibTeX (.bib)": "📚 BibTeX for this set (.bib)",
"빈칸 후보는 미확정 가설입니다 — 원문 이미지 대조 없이 인용·간행에 쓰지 마세요. 원문의 □는 고치지 않았습니다. 인용 세 형식(KCI·BibTeX·RIS)는 각 문서의 ❝ 인용 단추에서 바로 복사하거나 .bib·.ris로 받을 수 있습니다.": "Lacuna candidates are <b>unconfirmed hypotheses<\/b> — do not cite or publish them without checking the original image. □ in the original was not altered. Each document's <b>❝ cite<\/b> button also copies the three formats (KCI · BibTeX · RIS) or downloads <code>.bib<\/code>/<code>.ris<\/code>.",
"일상 키워드": "Everyday keywords",
"테마 관람 코스 20선": "20 theme courses",
"문서 726건편 200소장처 131곳문서유형 179종 → 9계열연대 1403–2000연대 미상 52": "131 collections",
"불러오는 중…": "Loading…",
"대기": "Waiting",
"정답입니다.": "Correct.",
"좋아요": "Like",
"닫기": "Close",
"▸ 펼치기": "▸ Expand",
"고문서 한 장": "A Sheet of Old Documents",
"나란히 비교": "Side by side",
"먼저 직접 맞혀 보시려면": "If you would rather guess first,",
"왼쪽 —": "Left —",
"오른쪽 —": "Right —",
"ChatGPT · 직접 만든 빌더": "ChatGPT · a builder you made",
"해설 듣기": "Listen to the commentary",
"⬇ 통합 연구 패키지 (.zip)": "⬇ Integrated research package (.zip)",
"다섯 파일": "five files",
"한 번에": "in one click",
"무압축(store)": "store (no compression)",
"UTF-8 플래그(0x0800)": "UTF-8 flag (0x0800)",
"서버로 보내는 바이트는 0": "zero bytes sent to the server",
"전체 726건 기준": "all 726 documents",
"726건": "726 documents",
"시대 세기 경계 · 연대 미상": "Period <em>century boundary · undated<\/em>",
"문서유형 179종 → 9계열": "Document type <em>179 types → 9 families<\/em>",
"소장처 131곳 가운데 상위 6곳 + 나머지 125곳": "Collections <em>top 6 of 131 + the other 125<\/em>",
"❝ 인용 · 📄 연구 메모": "❝ Citation · 📄 Research memo",
"📄 고문서 연구 메모·발췌록 (.doc)": "📄 Research memo &amp; excerpts — old documents (.doc)",
"소장처 131곳": "131 collections",
"해설과 검증": "Commentary &amp; verification",
"바로 가기": "Shortcuts",
"출처 · 라이선스": "Source &amp; license",
"맞는 편이 없습니다. 다른 키워드로 찾아보세요.": "No matching episode. Try another keyword.",
"⬇ 연구 패키지": "⬇ Research package",
"즐겨찾기 요약서(.doc)": "Favorites summary (.doc)",
"「통합 연구 패키지」는 지금 문서(두 문서를 나란히 보고 있으면 두 건 모두)를 다섯 파일로 묶어 한 번에 내려받습니다 — 00-안내.txt(읽는 순서·출처), 01-고문서-인용목록.csv(UTF-8 BOM · Excel에서 바로 열림), 02-서지.bib·03-서지.ris(참고문헌 관리), 04-체험-연구-요약서.doc(A4 · UTF-8 BOM). ZIP은 무압축(store)으로 브라우저 안에서 직접 만들고 파일 이름은 UTF-8 플래그(0x0800)를 세우며, CRC-32를 헤더와 중앙 디렉터리에 함께 적습니다. 서버로 보내는 바이트는 0입니다.": "“Integrated research package” bundles the current document (both documents when you are comparing two) into <b>five files<\/b> in <b>one click<\/b> — <code>00-안내.txt<\/code> (reading order and sources), <code>01-고문서-인용목록.csv<\/code> (UTF-8 BOM · opens straight in Excel), <code>02-서지.bib<\/code> and <code>03-서지.ris<\/code> (reference managers), <code>04-체험-연구-요약서.doc<\/code> (A4 · UTF-8 BOM). The ZIP is written in the browser with <b>store (no compression)<\/b>, file names carry the <b>UTF-8 flag (0x0800)<\/b>, and CRC-32 is written into both the local header and the central directory. <b>Zero bytes are sent to the server.<\/b>"
,
"한국어": "KO",
"한국어 해설로": "Korean commentary",
"★ 즐겨찾기": "★ Favourites",
"☆ 즐겨찾기에 모으기": "☆ Add to favourites",
"© 2026 송창기 Song Chang-gi · archive-tools v1.0.0 · 엮은이 github.com/changgi · 최종 갱신 2026-12-09": "© 2026 Song Chang-gi · archive-tools v1.0.0 · compiled by github.com/changgi · last updated 2026-12-09",
"1,256개 어휘 · 420문서": "1,256 terms · 420 documents",
"v1.0 운영 중 · 13도구": "v1.0 live · 13 tools",
"OPUS 5.5 · 200편 전수": "OPUS 5.5 · all 200 episodes",
"Opus 5.5 해설 데이터를 불러오지 못했습니다 —": "Could not load the Opus 5.5 commentary —",
"JSON으로 보기": "View as JSON",
"운영 서버에 EP.24#2 전문을 묻는 중…": "Asking the live server for the full text of EP.24#2…",
"빈칸 추정 라이브": "Blank inference, live",
"정답": "Right",
"후보 없음": "no candidate",
"미검토": "not reviewed",
"서버 응답 합계": "server response total",
"답하는 방식": "How it answers",
"v1.7.0 근거 채널 10종": "v1.7.0 · 10 evidence channels"
};
  var ATTR = {
"지금 화면의 문서(즐겨찾기가 있으면 즐겨찾기)를 A4 한 쪽 연구·체험 요약 브리핑(.doc)으로 내려받습니다 — 범위·체험 조건·핵심 수치·문서 요약·빈칸 근거·KCI 인용, 브라우저 안에서만 생성": "Downloads the documents on screen (your favourites if you have starred any) as a one-page A4 research and hands-on brief (.doc) — scope, session conditions, key figures, document summary, blank evidence and the KCI citation, built inside the browser only",
"예: 노비 · 혼인 · 이언적 · 1636 · 호구단자": "e.g. slave · marriage · Yi Eon-jeok · 1636 · household register",
"인물 · 지역 · 문서 종류 (예: 제주, 혼서)": "person · region · document type (e.g. Jeju, marriage letter)",
"한글 · 漢字 · 뜻풀이 (예: 판임관, 官誥)": "Hangul · 漢字 · meaning (e.g. 判任官, 官誥)",
"언어 전환": "Language",
"한국어": "KO",
"문서 검색": "Search documents",
"고문서 어휘·한자 통합 검색": "Search glossary and Hanja",
"이전 편 보기": "Previous episode",
"다음 편 보기": "Next episode",
"Opus 5.5 해설을 볼 편 고르기": "Choose an episode for the Opus 5.5 commentary",
"심사위원 1분 투어": "1-minute judge tour",
"이전 단계": "Previous step",
"투어 종료": "End the tour",
"Builder v1.0 운영 상태 — 확인 중": "Builder v1.0 status — checking",
"지금 화면에 걸린 문서(최대 60건)를 통합 연구 패키지(.zip) 다섯 파일로 묶어 내려받습니다 — 안내·CSV·BibTeX·RIS·요약서(.doc), 브라우저 안에서만 생성": "Downloads the documents on screen (up to 60) as a five-file research package (.zip) — guide, CSV, BibTeX, RIS and a summary (.doc), built inside the browser only",
"고른 편이나 테마 코스로 학생용 활동지·교사용 해설 정답지(.doc)를 만듭니다": "Builds a student worksheet and a teacher key (.doc) for the chosen episode or theme course",
"☆로 모은 문헌을 한 번에 비교하고 요약서(.doc)로 내려받습니다": "Compares the starred documents at once and downloads a summary (.doc)",
"학생 눈높이 설명·4지선다 퀴즈·교사 발문을 카드에 켭니다": "Turns on the student-level explanation, four-choice quiz and teacher prompts on each card",
"학술 인용과 연구 메모": "Citations and research memo",
"편별 도슨트": "Docent by episode"
};
  var BYID = {
"lead": "This is a gallery you can read in a minute without knowing Classical Chinese. Every document carries a <b>three-sentence commentary</b>, a <b>viewing point</b> and <b>one question</b> put to the visitor. Look things up in your own everyday words — marriage, tax, contract, exile. The <b>📊 distribution bars for 726 documents</b> at the top recount period, type and collection for whatever filter is on screen. Turn on <b>🎓 teacher &amp; student mode</b> and each episode opens a <b>student-level explanation, a four-choice quiz and teacher prompts</b>; pick one of the <b>131 holding institutions</b> on the left and the documents that household has kept come first, with their viewing points. The <b>🔍 glossary</b> finds any of the <b>1,256 terms</b> by Hangul, Hanja or meaning and jumps straight to that episode's <b>1-minute studio</b>. <b>📚 Worksheets</b> builds a <b>student worksheet</b> and a <b>teacher key</b> (<code>.doc</code>, A4 official-document form) for the chosen episode or theme course, and a theme course opens a <b>📦 course pack (.doc)</b> with its outline, documents, 1-minute docent, student quiz and teacher prompts. The <b>📖 10-card book and 50-minute lesson plan (.doc)</b> bundles ten cards and a full lesson plan (achievement standards, objectives, 5·35·10 minutes, prompts and model answers, glossary, rubric) into one A4 file. <b>❝ Cite</b> on any document opens <b>KCI · BibTeX · RIS</b> at once (copy, <code>.bib</code>, <code>.ris</code>, 0 B sent). <b>📄 Research memo (.doc)</b> gathers the transcription, translation, commentary and blank (□) evidence with the KCI citation and BibTeX appendix into one A4 file. Press <b>☆</b> to collect a document into <b>★ favourites</b> (this browser only, 0 B sent) and <b>★ favourites</b> compares their date, type, collection and commentary side by side and downloads a <b>favourites summary (.doc)</b>.",
"favLabel": "★ Favourites",
"favTitle": "Collect the documents you want and download a summary (.doc)"
};
  var TITLES = {
"studio.html": [
"고문서 한 장 · 1분 실전 체험실 — archive-tools MCP",
"A Sheet of Old Documents · 1-minute studio — archive-tools MCP"
],
"exhibit.html": [
"도슨트 전시관 · 고문서 726건 — archive-tools MCP",
"Docent gallery · 726 old documents — archive-tools MCP"
]
};
  var INLINE = { B: 1, STRONG: 1, EM: 1, I: 1, CODE: 1, SPAN: 1, A: 1, BR: 1, SMALL: 1, SUP: 1, SUB: 1, MARK: 1 };
  var SKIP = { SCRIPT: 1, STYLE: 1, PRE: 1, CODE: 1, TEXTAREA: 1, OPTION: 1, NOSCRIPT: 1, SVG: 1 };
  var lang = 'ko';
  var touched = [];      // 번역한 요소 (되돌리기용)
  var saved = new WeakMap(); // el -> 원래 innerHTML
  var origHTML = new WeakMap(); // el -> 번역 전 innerHTML (자식이 먼저 번역돼도 부모 원문을 잃지 않게)
  var attrSaved = new WeakMap();
  var origText = new WeakMap();   // 번역 전 원문 텍스트 (자식이 먼저 바뀌어도 부모 키를 잃지 않게)
  var INV = null;                 // 영문 → 국문 역사전(되돌리기 잃어버린 조각 구제용)
  var observer = null, timer = null;

  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function skip(el) {
    if (!el || !el.tagName) return true;
    if (SKIP[el.tagName]) return true;
    if (el.closest && el.closest('pre,code,script,style,textarea,[data-no-i18n]')) return true;
    return false;
  }
  function inlineOnly(el) {
    for (var i = 0; i < el.children.length; i++) {
      if (!INLINE[el.children[i].tagName]) return false;
    }
    return true;
  }
  function translateEl(el) {
    if (skip(el) || !inlineOnly(el)) return;
    var keyId = el.getAttribute && el.getAttribute('data-i18n-key');
    if (keyId && BYID[keyId]) {
      if (!saved.has(el)) saved.set(el, origHTML.has(el) ? origHTML.get(el) : el.innerHTML);
      if (el.innerHTML !== BYID[keyId]) el.innerHTML = BYID[keyId];
      if (touched.indexOf(el) < 0) touched.push(el);
      return;
    }
    var k = origText.has(el) ? origText.get(el) : norm(el.textContent);
    if (!k || !DICT[k]) return;
    if (!saved.has(el)) saved.set(el, origHTML.has(el) ? origHTML.get(el) : el.innerHTML);
    if (el.innerHTML !== DICT[k]) el.innerHTML = DICT[k];
    if (touched.indexOf(el) < 0) touched.push(el);
  }
  function translateAttrs(root) {
    var els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[aria-label],[title],[alt]') : [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (skip(el)) continue;
      var bag = attrSaved.get(el) || {};
      ['placeholder', 'aria-label', 'title', 'alt'].forEach(function (a) {
        if (!el.hasAttribute(a)) return;
        var v = el.getAttribute(a);
        if (bag[a] === undefined) bag[a] = v;
        var ko = bag[a];
        var en = ATTR[ko];
        el.setAttribute(a, (lang === 'en' && en) ? en : ko);
      });
      attrSaved.set(el, bag);
    }
  }
  function snapshot(root) {
    if (!root || root.nodeType !== 1) return;
    if (!origText.has(root)) origText.set(root, norm(root.textContent));
    if (!origHTML.has(root)) origHTML.set(root, root.innerHTML);
    var kids = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (var i = 0; i < kids.length; i++) {
      if (!origText.has(kids[i])) origText.set(kids[i], norm(kids[i].textContent));
      if (!origHTML.has(kids[i])) origHTML.set(kids[i], kids[i].innerHTML);
    }
  }
  function translateAll() {
    if (!document.body) return;
    snapshot(document.body);
    var all = document.body.querySelectorAll('*');
    var list = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.children.length > 80) continue;
      list.push(el);
    }
    // 깊은 요소부터 (자식이 먼저 바뀌어도 부모 키와 겹치지 않게)
    list.sort(function (a, b) { return depth(b) - depth(a); });
    for (var j = 0; j < list.length; j++) translateEl(list[j]);
    translateAttrs(document.body);
  }
  function translateSubtree(root) {
    if (!root || root.nodeType !== 1) return;
    snapshot(root);
    translateEl(root);
    var kids = root.querySelectorAll ? root.querySelectorAll('*') : [];
    var list = [];
    for (var i = 0; i < kids.length; i++) if (kids[i].children.length <= 80) list.push(kids[i]);
    list.sort(function (a, b) { return depth(b) - depth(a); });
    for (var j = 0; j < list.length; j++) translateEl(list[j]);
    translateAttrs(root);
  }
  function depth(el) { var d = 0; while (el && el.parentElement) { d++; el = el.parentElement; } return d; }
  function restore() {
    // 부모부터 되돌린다 — 부모 innerHTML을 원문으로 되돌리면 그 안의 자식도 함께 돌아가고,
    // 그때 사라진 자식은 isConnected/contains 검사에서 건너뛴다(자식부터 되돌리면 일부가 영문으로 남는다).
    var restored = [];
    for (var i = touched.length - 1; i >= 0; i--) {
      var el = touched[i];
      if (!el || !el.isConnected) continue;
      var covered = false;
      for (var k = 0; k < restored.length; k++) {
        if (restored[k] !== el && restored[k].contains(el)) { covered = true; break; }
      }
      if (covered) continue;
      var orig = saved.get(el);
      if (orig !== undefined && el.innerHTML !== orig) el.innerHTML = orig;
      restored.push(el);
    }
    touched = [];
    // 부모 innerHTML 교체 뒤 새로 생긴 자식은 원문 스냅샷이 없다 — 영문→국문 역사전으로 남은 조각을 되돌린다
    var inv = inverse();
    if (document.body) {
      var left = document.body.querySelectorAll('*');
      for (var j = 0; j < left.length; j++) {
        var e2 = left[j];
        if (!e2 || e2.children.length > 80 || skip(e2) || !inlineOnly(e2)) continue;
        var back = inv[norm(e2.textContent)];
        if (back && e2.innerHTML !== back) e2.innerHTML = back;
      }
    }
    translateAttrs(document.body);
  }
  function inverse() {
    if (INV) return INV;
    INV = {};
    for (var k in DICT) {
      if (!DICT.hasOwnProperty(k)) continue;
      var v = norm(String(DICT[k]).replace(/<[^>]*>/g, ' '));
      if (v && !INV[v]) INV[v] = k;
    }
    return INV;
  }
  function setTitle() {
    var file = (location.pathname.split('/').pop() || '').toLowerCase();
    var pair = TITLES[file];
    if (!pair) return;
    document.title = (lang === 'en') ? pair[1] : pair[0];
  }
  function markButtons() {
    var btns = document.querySelectorAll('[data-lang-btn]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', String(btns[i].getAttribute('data-lang-btn') === lang));
    }
    var one = document.getElementById('langTog');
    if (one) {
      one.textContent = (lang === 'en') ? 'KO' : 'EN';
      one.setAttribute('aria-label', (lang === 'en') ? '한국어로 보기' : 'View in English');
      one.setAttribute('title', (lang === 'en') ? '한국어로 보기' : 'View in English');
    }
  }
  /* 접속환경 자동 판별(2026-12-09) — 12-08 전 사이트 공통 방식과 같게 맞춘다.
   *   주소 ?lang= → 사용자가 고른 값(localStorage) → 시간대가 서울이거나 브라우저 언어가 ko면 한국어,
   *   그 밖은 영어. 자동 판별값은 저장하지 않는다(다음 방문에서 접속환경을 다시 본다). */
  function auto() {
    try {
      var tz = (window.Intl && Intl.DateTimeFormat && Intl.DateTimeFormat().resolvedOptions().timeZone) || '';
      var nl = String((navigator.languages && navigator.languages[0]) || navigator.language || '').toLowerCase();
      if (tz === 'Asia/Seoul' || tz === 'Asia/Pyongyang' || nl.indexOf('ko') === 0) return 'ko';
    } catch (e) {}
    return 'en';
  }
  function resolve() {
    var q = new URL(location.href).searchParams.get('lang');
    if (q === 'en' || q === 'ko') return q;
    var s = null;
    try { s = localStorage.getItem(KEY); } catch (e) {}
    if (s === 'en' || s === 'ko') return s;
    return auto();
  }
  function set(l, opts) {
    opts = opts || {};
    l = (l === 'en') ? 'en' : 'ko';
    if (l === lang && !opts.force) { markButtons(); return; }
    lang = l;
    document.documentElement.lang = l;
    document.documentElement.setAttribute('data-lang', l);
    if (!opts.noStore) { try { localStorage.setItem(KEY, l); } catch (e) {} }
    if (l === 'en') {
      translateAll();
      // <head> 선행 판별과 짝을 이루는 신호 — 이 속성이 붙어야 ?lang=en 본문이 보인다
      document.documentElement.setAttribute('data-i18n-ready', '1');
    } else {
      restore();
      document.documentElement.removeAttribute('data-i18n-ready');
    }
    setTitle();
    markButtons();
    if (!opts.noEvent) {
      try { window.dispatchEvent(new CustomEvent('at-lang', { detail: { lang: l } })); } catch (e) {}
    }
    if (!opts.noUrl && history.replaceState) {
      var u = new URL(location.href);
      if (l === 'en') u.searchParams.set('lang', 'en'); else u.searchParams.delete('lang');
      history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
    }
  }
  function toggle() { set(lang === 'en' ? 'ko' : 'en'); }
  function observe() {
    if (observer || !window.MutationObserver) return;
    observer = new MutationObserver(function (muts) {
      if (lang !== 'en') return;
      clearTimeout(timer);
      timer = setTimeout(function () {
        var roots = [];
        muts.forEach(function (m) { if (m.type === 'childList') {
          Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) roots.push(n); });
        } else if (m.type === 'characterData' && m.target.parentElement) roots.push(m.target.parentElement); });
        roots.forEach(function (r) { if (r && r.isConnected) translateSubtree(r); });
      }, 120);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function init() {
    var fromUrl = new URL(location.href).searchParams.get('lang');
    var stored = null;
    try { stored = localStorage.getItem(KEY); } catch (e) {}
    var l = resolve();
    if (fromUrl) { try { localStorage.setItem(KEY, fromUrl === 'en' ? 'en' : 'ko'); } catch (e) {} }
    var btns = document.querySelectorAll('[data-lang-btn]');
    for (var i = 0; i < btns.length; i++) {
      (function (b) { b.addEventListener('click', function () { set(b.getAttribute('data-lang-btn')); }); })(btns[i]);
    }
    var one = document.getElementById('langTog');
    if (one) one.addEventListener('click', toggle);
    observe();
    set(l, { force: true, noUrl: !fromUrl, noEvent: true, noStore: !fromUrl && !stored });
  }
  window.ATI18N = {
    set: set, get: function () { return lang; }, toggle: toggle, resolve: resolve,
    apply: function () { if (lang === 'en') translateAll(); },
    count: function () { return Object.keys(DICT).length + Object.keys(BYID).length; },
    dict: DICT, attr: ATTR, byId: BYID
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
