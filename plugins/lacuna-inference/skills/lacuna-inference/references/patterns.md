# 고문서 빈칸(□) 추정 패턴 사전

이 파일은 **사람(에이전트)과 스크립트가 함께 읽는 공통 사전**이다.
아래 `RULES-JSON` 블록은 `scripts/lacuna_infer.py`가 그대로 읽어 패턴 근거로 사용하고,
같은 내용을 사람이 읽을 수 있게 위쪽에 풀어 썼다. 규칙을 고치면 **두 곳을 함께** 고친다
(스크립트는 `--list-rules`로 실제 적용 중인 규칙을 보여 준다).

## 0. 절대 규칙 — 원문 불변

1. 원문(`original`)·판독(`read`)의 `□`는 **절대 지우거나 덮어쓰지 않는다.** 이 스크립트에는 원문을 되쓰는 옵션이 없다.
2. 모든 결과는 `추정(가설)`이며, `근거 유형`·`신뢰도`·`"미확정 참고용"` 경고와 함께만 낸다.
3. 신뢰도 `높음`도 **확정이 아니다.** 전시·간행·연구 인용에 쓰려면 반드시 ⑤ 원문 이미지 대조와 사람 검토를 거친다.
4. 해제·번역에 반영할 때는 `[추정]` 표시를 남기고, 검토자 이름과 날짜를 기록한다.

## 1. 연호·기년 기준표

연호의 첫 글자만 남아도 둘째 글자는 정형이라 좁힐 수 있다. 다만 `光`처럼 둘이 겹치는 글자는 후보가 둘이다.

| 연호 | 시작(서기) | 쓰인 시기 | 둘째 글자 |
|---|---|---|---|
| 洪武 | 1368 | 조선 초 문서의 명 연호 | 武 |
| 萬曆 | 1573 | 16~17세기 | 曆 |
| 天啓 | 1621 | 17세기 | 啓 |
| 崇禎 | 1628 | 17세기, 이후 `崇禎紀元後`로 계속 | 禎 |
| 順治 | 1644 | 17세기 | 治 |
| 康熙 | 1662 | 17~18세기 | 熙 |
| 雍正 | 1723 | 18세기 | 正 |
| 乾隆 | 1736 | 18세기 | 隆 |
| 嘉慶 | 1796 | 18~19세기 | 慶 |
| 道光 | 1821 | 19세기 | 光 |
| 咸豐 | 1851 | 19세기 | 豐 |
| 同治 | 1862 | 19세기 | 治 |
| 光緖 | 1875 | 19세기 말~20세기 초 | 緖 |
| 宣統 | 1909 | 20세기 초 | 統 |
| 開國 | 1392 | 1894~1895 공문서 기년 | 國 |
| 建陽 | 1896 | 1896~1897 | 陽 |
| 光武 | 1897 | 1897~1907 | 武 |
| 隆熙 | 1907 | 1907~1910 | 熙 |

- `崇禎紀元後 N년`은 1628년을 원년으로 센다(예: 崇禎紀元後五十四年 = 1681).
- `開國五百四年` = 1392+503 = 1895. `開國` 뒤 숫자는 세는 방식이 연호와 같다(원년=1392).
- 문서의 `year` 값은 **보조 근거**로만 쓴다. 원문 날짜와 어긋나면 원문이 이긴다(연대 추정이 틀린 경우가 있다).

## 2. 날짜·간지·수량

| 상황 | 예 | 후보 | 신뢰도 |
|---|---|---|---|
| `初□日` | 初□日 | 一~十 (초하루~초열흘) | 낮음 |
| `十□日`·`二十□日` | 二十□日 | 一~九 | 낮음 |
| `二十□行` | 陰曆八月二十□行 | **日** (`…日行` = 그날 거행) | 높음 |
| `□月` | 光武五年□月 | 一~十, 十一, 十二 (한 글자면 一~十) | 낮음 |
| `□日` (앞이 날짜 숫자가 아닐 때) | 光武四年□月 □日 | 一~十 | 낮음 |
| `第□戶`·`第□統`·`第□科` | 第一統第□戶 | 一~十 | 중간 |
| `□束`·`□負`·`□斗` | 田玖拾伍負□束 | 一~十, 壹貳參肆伍陸柒捌玖拾 | 낮음 |
| `甲□年` | 甲□年 | 子丑寅卯辰巳午未申酉戌亥 (12) | 낮음 |
| `□子年` | □子年 | 甲丙戊庚壬 (양지(陽支)에는 양간만) | 중간 |
| `□丑年` | □丑年 | 乙丁己辛癸 (음지(陰支)에는 음간만) | 중간 |

60갑자는 천간(10)과 지지(12)의 홀짝이 같을 때만 짝이 된다. 그래서 지지가 남아 있으면 천간 후보가 5개로, 천간이 남아 있으면 지지 후보가 6개로 줄어든다. 양지 = 子寅辰午申戌, 음지 = 丑卯巳未酉亥.

## 3. 관직·신분

| 상황 | 예 | 후보 | 신뢰도 |
|---|---|---|---|
| `□曹` | 贈嘉善大夫□曹參判 | 吏戶禮兵刑工 (6조) | 낮음~중간 |
| `□曹參判`·`□曹判書` | □曹參判兼同知經筵 | 위와 같음. 인물의 다른 문서·이력으로 확정 | 중간 |
| `贈□大夫` | 贈□大夫 | 通政·嘉善·崇政·正憲·資憲 등 | 낮음 |

관직 빈칸은 **그 인물의 다른 문서**(같은 `persons` 값)와 **같은 문중의 추증 교지**를 먼저 본다. `archive-tools`의 `교지`·`추증교지` 문서는 같은 사람이 여러 등급으로 반복 추증되므로, 다른 회차의 같은 이름 문서가 가장 좋은 근거다.

## 4. 서간·소지·상량문 투식

| 투식 | 위치 | 후보 | 설명 |
|---|---|---|---|
| `伏□` | 간찰 첫머리 | 惟 > 承 > 想 > 乞 > 望 > 以 | 伏惟(삼가 생각하건대)가 가장 흔하다 |
| `伏惟` | 첫머리 | 伏 | `□惟`로 남으면 伏 |
| `伏承` | 답장 첫머리 | 承 | 상대 편지를 받았다는 뜻 |
| `謹□` | 말미 | 拜 > 啓 > 言 > 呈 > 封 | 謹拜(삼가 절함)가 간찰 말미의 정형 |
| `□拜` | 말미 | 謹 | 위와 쌍 |
| `右謹□` | 소지 본문 | 言 > 陳 > 啓 > 呈 | 右謹言(삼가 아룁니다)이 소지 정형 |
| `兒郞偉拋樑□` | 상량문 | 東·西·南·北·上·下 | 상량문 정형구, 여섯 방위가 순서대로 |
| `維歲次□` | 제문·축문 | 干支 | 維歲次 + 간지 + 월 + 일 + 간지 |

투식은 **문서 종류(`type`)와 위치**를 함께 봐야 한다. `type`이 `간찰`·`편지`면 伏惟/謹拜, `소지`·`전령`이면 右謹言·爲相考事, `상량문`(고목·상량문)이면 拋樑 여섯 방위가 기본값이다.

## 5. 전거(경전·고전) 대조

고문서는 경전·고전을 그대로 인용하는 경우가 많다. 빈칸이 인용문 안에 있으면 원전의 글자로 채울 수 있다. 아래는 이 코퍼스에서 실제로 보이는 대표 구절과 출전이다(출전 표기는 통용되는 것만 실었다).

| 구절 | 출전 | 이 코퍼스의 예 |
|---|---|---|
| 君子之道 造端乎夫婦 | 中庸 12장 | 婚禮笏記 `道之造端 在乎夫婦` |
| 昏禮者 禮之本也 | 禮記 昏義 | 혼서·혼례 홀기 |
| 積善之家 必有餘慶 | 周易 坤卦 文言 | 분재기·유서 첫머리 |
| 學而時習之 不亦說乎 | 論語 學而 | 시권·서序 |
| 老吾老以及人之老 幼吾幼以及人之幼 | 孟子 梁惠王上 | 향약·계문 |
| 修身齊家治國平天下 | 大學 經一章 | 가훈·서문 |
| 天地玄黃 宇宙洪荒 | 千字文 | 서식 첫머리·습자 |
| 夙興夜寐 毋忝爾所生 | 詩經 小雅 小明 | 유서·가훈 |

인용 대조는 **원문이 실제로 그 구절을 옮긴 경우에만** 쓴다. 부분만 비슷하다고 채우면 위험하므로, 전거 일치는 신뢰도 `중간`을 넘기지 않는다(원전 판본 차이 때문에 글자가 다를 수 있다).

## 6. 이미지 잔존 필획 확인 (⑤)

스크립트는 빈칸마다 원문 이미지 주소를 함께 낸다.

- IIIF 원본: `<iiif>/<img>` (예: `https://changgi.github.io/archive-tools-next/iiif/gyeongseongdang-chajeong/02.jpg`)
- IIIF 캔버스: `<iiif>canvas/<o>`
- 한국고문서자료관 뷰어: 문서의 `viewer` 값

확인 순서:
1. 캔버스를 열어 빈칸 위치를 찾는다(줄 번호와 앞뒤 글자로 위치를 잡는다).
2. `□` 자리에 남은 필획(삐침·가로획·점·먹 번짐의 방향)을 본다.
3. 후보 글자의 필획과 맞는지 대조한다. 특히 日/曰, 己/已/巳, 未/末, 士/土, 天/夭, 大/太, 白/百은 필획 하나로 갈린다.
4. 맞으면 그 사실을 기록하고 신뢰도를 `높음`으로 올린다. **스크립트는 이미지 판독을 대신하지 않는다.**
5. 이미지에서도 판독이 안 되면 `미판독`으로 남긴다. 채우지 않는 것이 정답인 경우가 있다.

## 7. 유형 정합 — 규칙이 쓰이는 문서

v1.1부터 규칙에 `types`를 적어 **그 문서 유형에서만** 쓰이게 할 수 있다. 유형을 모르는 문서(빈 값)에는 그대로 적용한다 — 근거를 모른다고 버리지 않는다.

| 계열 | 적용 유형(`types`) | 이유 |
|---|---|---|
| 서간 투식·말미(伏惟·謹拜·上白·下鑑·餘萬·不備·仰德) | 편지 · 간찰 · 왕복서간 · 언간 · 상서 · 소장 · 발괄 · 청원서 | 伏惟·謹拜는 편지의 정형이다. 시권(試券)·절목에 `□惟`가 와도 伏惟가 아니다 |
| 소지·공문 투식(右謹言·爲相考事·爲白有) | 소지 · 전령 · 입안 · 등장 · 발괄 · 소장 · 청원서 · 완문 · 첩정 · 감결 | 右謹言·爲白乎는 아전이 올리는 공문의 정형 |
| 차첩 겸임(兼□□使) | 차첩 · 전령 · 완문 · 첩정 | 兼防禦使·兼節制使가 差定事와 함께 온다 |
| 호구 통호(第□統) | 준호구 · 호구단자 · 호적표 · 호적소정식조례성책 | 통호는 호적류에만 있다 |

## 8. v1.1 추가 규칙 (2026-12-02)

이번 판에서 더한 규칙이다. 모두 조선시대 문서의 정형·폐쇄집합에 근거한다.

| 규칙 | 자리 | 후보 | 근거 |
|---|---|---|---|
| `gyeomsa` | 兼□□使 | 防禦·節制·察理·觀察·兵馬·水軍 | 차첩·전령의 겸임 관직. 差定事와 함께 온다 |
| `moon-yun` | 閏□月 | 二~十二 | 윤달은 二月 이후에만 든다 — 閏正月은 없다 |
| `sijin` | □時 | 子丑寅卯辰巳午未申酉戌亥 | 십이시진 — 12지의 폐쇄집합 |
| `gyeong` | □更 | 一~五 | 하룻밤은 오경(五更) |
| `pumgye` | 正·從 □品 | 一~九 | 문무 관阶 18등(正從 각 9품) |
| `jeung-daebu` | 贈□大夫 | 通政·嘉善·崇政·正憲·資憲 | 추증 산계 |
| `baek-mun` | 爲白□ | 有·乎·去·遣·臥·昆 | 공문 白文 정형(爲白有·爲白乎·爲白去) |
| `sang-go-sa` | 爲□考事 | 相 | 소지·전령 첫 구절 爲相考事 |
| `sang-baek`·`ha-gam`·`yeo-man`·`bul-bi`·`ang-deok` | 上□·下□·餘□·不□·仰□ | 白書狀 · 鑑札書 · 萬祈不備 · 備宣 · 德請俟稟 | 간찰 첫머리·말미의 정형 |
| `seo-ryu`·`do-seo` | 着□·□署 | 署名手押 · 着圖 | 문서 말미의 서명·수압·관인 |
| `ho-gu-tong` | 第□統 | 一~十 | 호적류의 통호 |
| `nab-bok` | □卜 | 一~十 | 전답 면적 단위 卜(복) |

## 8-2. v1.2 추가 규칙 (2026-12-02) — 관제·경전·투식 30종

규칙을 34종에서 64종으로 늘렸다. 모두 조선시대 문서의 정형·폐쇄집합이며, 빈칸 앞뒤가 함께 남아 있을 때만 건다.

| 규칙 | 자리 | 후보 | 근거 |
|---|---|---|---|
| `office-ui` | □政府 | 議 | 의정부(議政府) |
| `seungjeong`·`seungjeong2` | 承□院 · 承政□ | 政 · 院 | 승정원(承政院) |
| `sagan` | 司□院 | 諫 | 사간원(司諫院) |
| `sahon` | 司□府 | 憲 | 사헌부(司憲府) |
| `bibeon`·`bibeon2` | 備□司 · 備邊□ | 邊 · 司 | 비변사(備邊司) |
| `seungji` | 承□旨 | 旨 | 승지(承旨) |
| `panseo` | 判□書 | 書 | 판서(判書) |
| `champan` | 參□判·議 | 判 · 議 | 참판·참의(參判·參議) |
| `dangsang` | 堂□上·下 | 上 · 下 | 당상관·당하관(堂上官·堂下官) |
| `yukjo-rev` | 吏·戶·禮·兵·刑·工□ | 曹 | 육조(六曹)의 끝 글자 |
| `gyeongyeon` | 經□筵 | 筵 | 경연(經筵) |
| `chunchugwan`·`chunchugwan2` | 春□秋 · 春秋□ | 秋 · 館 | 춘추관(春秋館) |
| `noneo-seup` | 學而時□之 | 習 | 論語 學而 |
| `myeongdeok` | 在明□德 | 德 | 大學 經一章 |
| `jungyong` | 中□庸 | 庸 | 中庸 |
| `saseo` | 四□書 | 書 | 四書 |
| `ini` | 仁□義 | 義 | 仁義 |
| `cheonji` | 天□地 | 地 | 天地 |
| `cheonjamun` | 天地玄□黃 | 黃 | 千字文 |
| `donusu` | 頓□首 | 首 | 간찰 말미 頓首 |
| `baekbae` | 百□拜 | 拜 | 百拜 |
| `gamchi` | 敢□此 | 此 | 소지·발괄 敢此 |
| `jeonryeong` | 傳□令 | 令 | 전령(傳令) |
| `yuji`·`gyoji` | 諭□旨 · 敎□旨 | 旨 | 유지(諭旨)·교지(敎旨) |
| `chajeong` | 差□定 | 定 | 차정(差定) — 차첩·전령 |
| `sangseo` | 上□書 | 書 | 상서(上書) |

전거(③)도 3종 보강했다 — 大學 在明明德, 中庸 率性之謂道, 論語 學而時習之.

## 8-3. v1.3.0 추가 규칙 (2026-12-02, 문서 13종) — 미해결 문서 돌파

`curation.html` 인덱스의 **문서 59건(후보 없음)**·102건(낮음)의 빈칸 문맥을 전부 훑어,
그 자리에서 근거를 댈 수 있는 것만 13종으로 더했다. 초서·한글 편지·인명·가림(마스킹)처럼
근거를 댈 수 없는 자리는 **비워 두었다**(62자리 그대로 후보 없음).

| 규칙 | 자리 | 후보 | 근거 |
|---|---|---|---|
| `seong-gyeong` | 以至於□經賢傳 | 聖 | 聖經賢傳(성경현전) — 표준국어대사정·한국민족문화대백과(이언적)의 유학 상용구 |
| `mak-ga` | 百弊蝟集 莫□支 | 可 | 莫可~(더 이상 ~할 수 없다) 붙여 쓰는 부정 정형 |
| `jin-mil` | 縝(?)□ 天民 | 密 | 縝密 — 縝과만 붙는 어휘 |
| `su-sang` | 鬚雪鬢□扶携 | 霜 | 鬚雪鬢霜 — 雪/霜 노년 대구(짧은 시구) |
| `yanggi-sang` | 陽氣之或□ | 傷 | 같은 답안 앞단 '惟恐其或傷'과 짝을 이룸(한 글 안 반복) |
| `wi-jang-hu` | 時審哀□違常 | 候 | 위장(慰狀)의 哀候(상중 안부) |
| `gomoek-deung` | 敎是白乎□ 今日還營 | 等·亦 | 이두 연결 어미(白乎等以·白乎亦 — 코퍼스 7곳) |
| `usaeng` | 愚□은 弟兄이 | 生·弟 | 간찰 자기칭 愚生/愚弟 |
| `gosin-beopjeon` | 依法□臣追贈 | 典 | 고신·교지 근거 문구 '依法典追贈'(코퍼스 10곳) |
| `seungcha` | 把總陞(?)□本官中 | 差 | 陞差(승차) — 승진 임명 |
| `hyojeong-huwanghu` | 孝定□ … 祔太廟 | 王 | 1906년 문서의 효정왕후 시호는 孝定王后(皇后 추존은 1908년) |
| `andong-gim` | □동김씨 노가재공댁 | 安 | 安東金氏 — 한글·한자 본관 병기(노가재 김창업 집안) |
| `jangsa-bangwi` | 先破□方 | 子丑寅卯辰巳午未申酉戌亥 | 택일 방위 — 12지 폐쇄집합(같은 집안 택일기 EP.149#3 '先破酉') |

- `types`를 적은 규칙은 `wi-jang-hu` 하나다 — 哀候는 위장·간찰에서만 쓴다.
- `seungcha`·`jin-mil`은 판독 불확실 표시 `(?)`가 낀 자리를 겨냥해 `\(\?\)$`를 포함한다.
- `jangsa-bangwi`만 폐쇄집합 12지로 `medium`(중간), 나머지는 `low`(낮음)다. 聖經賢傳처럼 전거가 분명한 것은 `medium`이다.

## 9. 기계 판독용 규칙 (RULES-JSON)

아래 블록의 `rules`는 패턴 규칙, `citations`는 전거 대조 사전이다.
`left`는 빈칸 **바로 앞** 문자열에 대한 정규식(끝에 고정), `right`는 **바로 뒤** 문자열에 대한 정규식(앞에 고정),
`right_contains`는 뒤 문맥 6자 안에 반드시 있어야 하는 문자열, `run`은 빈칸 길이 범위다.
`candidates_by_left`가 있으면 앞 글자에 따라 후보가 달라진다.

<!-- RULES-JSON-BEGIN -->
```json
{
  "version": "1.3.0",
  "rules": [
    {
      "id": "era-char",
      "slot": "연호",
      "evidence_type": "structural",
      "left": "(康|乾|嘉|道|咸|同|光|崇|萬|順|雍|隆|建|開|宣|天|洪)$",
      "right_contains": [
        "年",
        "月",
        "日",
        "元"
      ],
      "run": [
        1,
        2
      ],
      "candidates_by_left": {
        "康": [
          "熙"
        ],
        "乾": [
          "隆"
        ],
        "嘉": [
          "慶"
        ],
        "道": [
          "光"
        ],
        "咸": [
          "豐"
        ],
        "同": [
          "治"
        ],
        "光": [
          "緖",
          "武"
        ],
        "崇": [
          "禎"
        ],
        "萬": [
          "曆"
        ],
        "順": [
          "治"
        ],
        "雍": [
          "正"
        ],
        "隆": [
          "熙"
        ],
        "建": [
          "陽"
        ],
        "開": [
          "國"
        ],
        "宣": [
          "統"
        ],
        "天": [
          "啓"
        ],
        "洪": [
          "武"
        ]
      },
      "strength": "high",
      "basis": "연호는 두 글자 정형이라 앞 글자만으로 뒷 글자를 좁힐 수 있다. 光만 光緖·光武 둘."
    },
    {
      "id": "era-year",
      "slot": "연호 연수",
      "evidence_type": "structural",
      "left": "(康熙|乾隆|嘉慶|道光|咸豐|同治|光緖|光武|建陽|開國|崇禎紀元後|萬曆|順治|雍正|隆熙|崇禎|天啓|宣統)$",
      "right": "^(元|[一二三四五六七八九十廿卅]{0,3})(年|월)",
      "run": [
        1,
        3
      ],
      "candidates": [
        "元",
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十",
        "十一",
        "十二",
        "二十",
        "三十",
        "四十",
        "五十",
        "六十"
      ],
      "strength": "low",
      "basis": "연호 뒤 연수 자리. 연호 시작 연도와 문서의 다른 날짜로 범위를 좁힌 뒤 고른다."
    },
    {
      "id": "day-digit",
      "slot": "날짜(일)",
      "evidence_type": "structural",
      "left": "(初|十|二十|三十|廿|卅)$",
      "right": "^(日|行)",
      "run": [
        1,
        1
      ],
      "candidates": [
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十"
      ],
      "strength": "low",
      "basis": "初 뒤는 초하루~초열흘, 十·二十·三十 뒤는 一~九. 한 달 안의 날짜라 폐쇄집합이다."
    },
    {
      "id": "day-haeng",
      "slot": "날짜(일) + 거행",
      "evidence_type": "idiom",
      "left": "(十|二十|三十)$",
      "right": "^(行)",
      "run": [
        1,
        1
      ],
      "candidates": [
        "日"
      ],
      "strength": "high",
      "basis": "…日行은 '그날 거행'의 정형. 數字가 와서는 行과 이어지지 않는다."
    },
    {
      "id": "month-digit",
      "slot": "날짜(월)",
      "evidence_type": "structural",
      "left": "(年|閏|元)$",
      "right": "^月",
      "run": [
        1,
        2
      ],
      "candidates": [
        "正",
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十",
        "十一",
        "十二"
      ],
      "strength": "low",
      "basis": "월은 1~12의 폐쇄집합. 빈칸이 한 글자면 十一·十二는 들어갈 수 없다."
    },
    {
      "id": "month-bare",
      "slot": "날짜(월)",
      "evidence_type": "structural",
      "right": "^月",
      "run": [
        1,
        2
      ],
      "candidates": [
        "正",
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十",
        "十一",
        "十二"
      ],
      "strength": "low",
      "basis": "□月은 거의 언제나 달 수. 1~12의 폐쇄집합이라 후보를 좁힐 수 있다."
    },
    {
      "id": "day-bare",
      "slot": "날짜(일)",
      "evidence_type": "structural",
      "right": "^日",
      "run": [
        1,
        1
      ],
      "candidates": [
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十"
      ],
      "strength": "low",
      "basis": "□日은 날짜의 일. 앞에 初·十·二十이 없어도 一~十로 좁힌다."
    },
    {
      "id": "jo-changwan",
      "slot": "관직(육조)",
      "evidence_type": "structural",
      "right": "^曹",
      "run": [
        1,
        1
      ],
      "candidates": [
        "吏",
        "戶",
        "禮",
        "兵",
        "刑",
        "工"
      ],
      "strength": "low",
      "basis": "조선의 육조는 吏戶禮兵刑工 여섯으로 닫혀 있다. 인물 이력·다른 문서로 확정한다."
    },
    {
      "id": "rank-number",
      "slot": "서식 번호",
      "evidence_type": "structural",
      "left": "第$",
      "right": "^(戶|統|科|人|等|차|번)",
      "run": [
        1,
        2
      ],
      "candidates": [
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十"
      ],
      "strength": "medium",
      "basis": "第 뒤 호·통·과·인 번호. 같은 문서 안의 다른 번호가 연속되면 그 흐름을 따른다."
    },
    {
      "id": "numeral-unit",
      "slot": "수량·단위",
      "evidence_type": "structural",
      "right": "^(束|負|結|斗|升|石|兩|錢|匹|疋|間|尺|寸|口|명|냥|전|원|里)",
      "run": [
        1,
        2
      ],
      "candidates": [
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十",
        "壹",
        "貳",
        "參",
        "肆",
        "伍",
        "陸",
        "柒",
        "捌",
        "玖",
        "拾"
      ],
      "strength": "low",
      "basis": "단위 앞 숫자. 양안(量案)은 壹貳參, 일반 문서는 一二三을 쓴다."
    },
    {
      "id": "ganji-branch",
      "slot": "간지(지지)",
      "evidence_type": "structural",
      "left": "(甲|乙|丙|丁|戊|己|庚|辛|壬|癸)$",
      "right_contains": [
        "年",
        "月",
        "日",
        "時",
        "生",
        "생"
      ],
      "run": [
        1,
        1
      ],
      "candidates": [
        "子",
        "丑",
        "寅",
        "卯",
        "辰",
        "巳",
        "午",
        "未",
        "申",
        "酉",
        "戌",
        "亥"
      ],
      "strength": "low",
      "basis": "천간 뒤 지지. 60갑자에서 짝이 맞는 지지만 가능하다."
    },
    {
      "id": "ganji-stem",
      "slot": "간지(천간)",
      "evidence_type": "structural",
      "right": "^(子|丑|寅|卯|辰|巳|午|未|申|酉|戌|亥)",
      "run": [
        1,
        1
      ],
      "candidates_by_right": {
        "子": [
          "甲",
          "丙",
          "戊",
          "庚",
          "壬"
        ],
        "寅": [
          "甲",
          "丙",
          "戊",
          "庚",
          "壬"
        ],
        "辰": [
          "甲",
          "丙",
          "戊",
          "庚",
          "壬"
        ],
        "午": [
          "甲",
          "丙",
          "戊",
          "庚",
          "壬"
        ],
        "申": [
          "甲",
          "丙",
          "戊",
          "庚",
          "壬"
        ],
        "戌": [
          "甲",
          "丙",
          "戊",
          "庚",
          "壬"
        ],
        "丑": [
          "乙",
          "丁",
          "己",
          "辛",
          "癸"
        ],
        "卯": [
          "乙",
          "丁",
          "己",
          "辛",
          "癸"
        ],
        "巳": [
          "乙",
          "丁",
          "己",
          "辛",
          "癸"
        ],
        "未": [
          "乙",
          "丁",
          "己",
          "辛",
          "癸"
        ],
        "酉": [
          "乙",
          "丁",
          "己",
          "辛",
          "癸"
        ],
        "亥": [
          "乙",
          "丁",
          "己",
          "辛",
          "癸"
        ]
      },
      "strength": "medium",
      "basis": "지지의 홀짝에 따라 천간이 5개로 줄어든다(양지=甲丙戊庚壬, 음지=乙丁己辛癸)."
    },
    {
      "id": "idiom-vobye",
      "slot": "서간 투식",
      "evidence_type": "idiom",
      "left": "伏$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "惟",
        "承",
        "想",
        "乞",
        "望",
        "以"
      ],
      "strength": "medium",
      "basis": "간찰 첫머리 伏惟·伏承·伏想·伏乞·伏望·伏以. 伏惟가 가장 흔하다.",
      "types": [
        "편지",
        "간찰",
        "왕복서간",
        "언간",
        "상서",
        "소장",
        "발괄",
        "청원서"
      ]
    },
    {
      "id": "idiom-vobye-head",
      "slot": "서간 투식",
      "evidence_type": "idiom",
      "right": "^惟",
      "run": [
        1,
        1
      ],
      "candidates": [
        "伏"
      ],
      "strength": "medium",
      "basis": "□惟는 伏惟. 서간 첫머리 정형.",
      "types": [
        "편지",
        "간찰",
        "왕복서간",
        "언간",
        "상서",
        "소장",
        "발괄",
        "청원서"
      ]
    },
    {
      "id": "idiom-geunbae",
      "slot": "서간 말미",
      "evidence_type": "idiom",
      "left": "謹$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "拜",
        "啓",
        "言",
        "呈",
        "封",
        "書"
      ],
      "strength": "medium",
      "basis": "간찰 말미 謹拜·謹啓·謹言·謹封. 謹拜가 가장 흔하다.",
      "types": [
        "편지",
        "간찰",
        "왕복서간",
        "언간",
        "상서",
        "소장",
        "발괄",
        "청원서"
      ]
    },
    {
      "id": "idiom-geunbae-head",
      "slot": "서간 말미",
      "evidence_type": "idiom",
      "right": "^拜",
      "run": [
        1,
        1
      ],
      "candidates": [
        "謹"
      ],
      "strength": "medium",
      "basis": "□拜는 謹拜. 이름 뒤에 붙는 말미 정형.",
      "types": [
        "편지",
        "간찰",
        "왕복서간",
        "언간",
        "상서",
        "소장",
        "발괄",
        "청원서"
      ]
    },
    {
      "id": "idiom-right-jin",
      "slot": "소지 투식",
      "evidence_type": "idiom",
      "left": "右謹$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "言",
        "陳",
        "啓",
        "呈"
      ],
      "strength": "medium",
      "basis": "소지 본문 右謹言·右謹陳. 言이 가장 흔하다.",
      "types": [
        "소지",
        "전령",
        "입안",
        "등장",
        "발괄",
        "소장",
        "청원서",
        "완문",
        "첩정",
        "감결"
      ]
    },
    {
      "id": "gyeomsa",
      "slot": "관직(겸임)",
      "evidence_type": "idiom",
      "left": "兼$",
      "right": "^使",
      "run": [
        2,
        2
      ],
      "candidates": [
        "防禦",
        "節制",
        "察理",
        "觀察",
        "兵馬",
        "水軍"
      ],
      "strength": "medium",
      "types": [
        "차첩",
        "전령",
        "완문",
        "첩정"
      ],
      "basis": "차첩·전령의 兼□□使 — 防禦使·節制使·察理使가 정형이고, 差定事와 함께 온다."
    },
    {
      "id": "moon-yun",
      "slot": "날짜(월)",
      "evidence_type": "structural",
      "left": "閏$",
      "right": "^月",
      "run": [
        1,
        1
      ],
      "candidates": [
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十",
        "十一",
        "十二"
      ],
      "strength": "medium",
      "basis": "윤달은 二月 이후에만 든다 — 閏正月은 없다(중국·조선 역법)."
    },
    {
      "id": "sijin",
      "slot": "시각(시진)",
      "evidence_type": "structural",
      "right": "^時",
      "run": [
        1,
        1
      ],
      "candidates": [
        "子",
        "丑",
        "寅",
        "卯",
        "辰",
        "巳",
        "午",
        "未",
        "申",
        "酉",
        "戌",
        "亥"
      ],
      "strength": "low",
      "basis": "□時는 십이시진 — 12지의 폐쇄집합."
    },
    {
      "id": "gyeong",
      "slot": "시각(경)",
      "evidence_type": "structural",
      "right": "^更",
      "run": [
        1,
        1
      ],
      "candidates": [
        "一",
        "二",
        "三",
        "四",
        "五"
      ],
      "strength": "medium",
      "basis": "하룻밤은 오경(五更) — □更은 1~5로 닫힌 집합."
    },
    {
      "id": "pumgye",
      "slot": "품계",
      "evidence_type": "structural",
      "left": "(正|從)$",
      "right": "^品",
      "run": [
        1,
        1
      ],
      "candidates": [
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九"
      ],
      "strength": "medium",
      "basis": "조선 문무 관阶은 正·從 각 1~9품, 모두 18등이다."
    },
    {
      "id": "jeung-daebu",
      "slot": "관직(증직)",
      "evidence_type": "structural",
      "left": "贈$",
      "right": "^大夫",
      "run": [
        1,
        1
      ],
      "candidates": [
        "通政",
        "嘉善",
        "崇政",
        "正憲",
        "資憲"
      ],
      "strength": "low",
      "basis": "贈□大夫는 추증 산계 — 通政·嘉善·崇政·正憲·資憲이 쓰인다."
    },
    {
      "id": "baek-mun",
      "slot": "공문 투식",
      "evidence_type": "idiom",
      "left": "爲白$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "有",
        "乎",
        "去",
        "遣",
        "臥",
        "昆"
      ],
      "strength": "medium",
      "types": [
        "소지",
        "전령",
        "입안",
        "등장",
        "발괄",
        "소장",
        "청원서",
        "완문",
        "첩정",
        "감결"
      ],
      "basis": "공문서 白文 정형 — 爲白有·爲白乎·爲白去·爲白遣. 有·乎가 가장 흔하다."
    },
    {
      "id": "sang-go-sa",
      "slot": "소지 투식",
      "evidence_type": "idiom",
      "left": "爲$",
      "right": "^考事",
      "run": [
        1,
        1
      ],
      "candidates": [
        "相"
      ],
      "strength": "medium",
      "types": [
        "소지",
        "전령",
        "입안",
        "등장",
        "발괄",
        "소장",
        "청원서",
        "완문",
        "첩정",
        "감결"
      ],
      "basis": "소지·전령 첫 구절 爲相考事(위상고사)의 정형."
    },
    {
      "id": "sang-baek",
      "slot": "서간 투식",
      "evidence_type": "idiom",
      "left": "上$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "白",
        "書",
        "狀"
      ],
      "strength": "low",
      "types": [
        "편지",
        "간찰",
        "왕복서간",
        "언간",
        "상서",
        "소장",
        "발괄",
        "청원서"
      ],
      "basis": "간찰 첫머리 上白·上書·上狀."
    },
    {
      "id": "ha-gam",
      "slot": "서간 말미",
      "evidence_type": "idiom",
      "left": "下$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "鑑",
        "札",
        "書"
      ],
      "strength": "low",
      "types": [
        "편지",
        "간찰",
        "왕복서간",
        "언간",
        "상서",
        "소장",
        "발괄",
        "청원서"
      ],
      "basis": "간찰 말미 下鑑·下札·下書."
    },
    {
      "id": "yeo-man",
      "slot": "서간 말미",
      "evidence_type": "idiom",
      "left": "餘$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "萬",
        "祈",
        "不備"
      ],
      "strength": "low",
      "types": [
        "편지",
        "간찰",
        "왕복서간",
        "언간",
        "상서",
        "소장",
        "발괄",
        "청원서"
      ],
      "basis": "간찰 말미 餘萬·餘祈·餘不備. 餘萬이 가장 흔하다."
    },
    {
      "id": "bul-bi",
      "slot": "서간 말미",
      "evidence_type": "idiom",
      "left": "不$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "備",
        "宣"
      ],
      "strength": "low",
      "types": [
        "편지",
        "간찰",
        "왕복서간",
        "언간",
        "상서",
        "소장",
        "발괄",
        "청원서"
      ],
      "basis": "간찰 말미 不備·不宣 — 편지 끝 인사."
    },
    {
      "id": "ang-deok",
      "slot": "서간 투식",
      "evidence_type": "idiom",
      "left": "仰$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "德",
        "請",
        "俟",
        "稟"
      ],
      "strength": "low",
      "types": [
        "편지",
        "간찰",
        "왕복서간",
        "언간",
        "상서",
        "소장",
        "발괄",
        "청원서"
      ],
      "basis": "간찰 仰德·仰請·仰俟."
    },
    {
      "id": "seo-ryu",
      "slot": "수결·서압",
      "evidence_type": "idiom",
      "left": "着$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "署",
        "名",
        "手",
        "押"
      ],
      "strength": "medium",
      "basis": "문서 말미 着署·着名·着手寸 — 서명·수결 표시."
    },
    {
      "id": "do-seo",
      "slot": "수결·서압",
      "evidence_type": "idiom",
      "right": "^署",
      "run": [
        1,
        1
      ],
      "candidates": [
        "着",
        "圖"
      ],
      "strength": "medium",
      "basis": "□署는 着署 또는 圖署(관인)."
    },
    {
      "id": "ho-gu-tong",
      "slot": "호구 정형",
      "evidence_type": "structural",
      "left": "第$",
      "right": "^統",
      "run": [
        1,
        1
      ],
      "candidates": [
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十"
      ],
      "strength": "medium",
      "types": [
        "준호구",
        "호구단자",
        "호적표",
        "호적소정식조례성책"
      ],
      "basis": "호구단자·준호구의 第□統 — 통호 번호."
    },
    {
      "id": "nab-bok",
      "slot": "수량·단위",
      "evidence_type": "structural",
      "right": "^卜",
      "run": [
        1,
        1
      ],
      "candidates": [
        "一",
        "二",
        "三",
        "四",
        "五",
        "六",
        "七",
        "八",
        "九",
        "十"
      ],
      "strength": "low",
      "basis": "전답 면적 단위 卜(복) 앞의 수량."
    },
    {
      "id": "office-ui",
      "slot": "관제·의정부",
      "evidence_type": "structural",
      "right": "^政府",
      "run": [
        1,
        1
      ],
      "candidates": [
        "議"
      ],
      "strength": "medium",
      "basis": "議政府 — 빈칸 뒤가 政府면 앞은 議."
    },
    {
      "id": "seungjeong",
      "slot": "관제·승정원",
      "evidence_type": "structural",
      "left": "承$",
      "right": "^院",
      "run": [
        1,
        1
      ],
      "candidates": [
        "政"
      ],
      "strength": "medium",
      "basis": "承政院 — 승정원 정형."
    },
    {
      "id": "seungjeong2",
      "slot": "관제·승정원",
      "evidence_type": "structural",
      "left": "承政$",
      "right": "^院",
      "run": [
        1,
        1
      ],
      "candidates": [
        "院"
      ],
      "strength": "medium",
      "basis": "承政□ — 承政院의 끝 글자."
    },
    {
      "id": "sagan",
      "slot": "관제·사헌부",
      "evidence_type": "structural",
      "left": "司$",
      "right": "^院",
      "run": [
        1,
        1
      ],
      "candidates": [
        "諫"
      ],
      "strength": "medium",
      "basis": "司諫院 — 사간원 정형."
    },
    {
      "id": "sahon",
      "slot": "관제·사헌부",
      "evidence_type": "structural",
      "left": "司$",
      "right": "^府",
      "run": [
        1,
        1
      ],
      "candidates": [
        "憲"
      ],
      "strength": "medium",
      "basis": "司憲府 — 사헌부 정형."
    },
    {
      "id": "bibeon",
      "slot": "관제·비변사",
      "evidence_type": "structural",
      "left": "備$",
      "right": "^司",
      "run": [
        1,
        1
      ],
      "candidates": [
        "邊"
      ],
      "strength": "medium",
      "basis": "備邊司 — 비변사 정형."
    },
    {
      "id": "bibeon2",
      "slot": "관제·비변사",
      "evidence_type": "structural",
      "left": "備邊$",
      "right": "^司",
      "run": [
        1,
        1
      ],
      "candidates": [
        "司"
      ],
      "strength": "medium",
      "basis": "備邊□ — 비변사의 끝 글자."
    },
    {
      "id": "seungji",
      "slot": "관제·승지",
      "evidence_type": "structural",
      "left": "承$",
      "right": "^旨",
      "run": [
        1,
        1
      ],
      "candidates": [
        "旨"
      ],
      "strength": "medium",
      "basis": "承旨 — 승지. 承政院과 달리 뒤가 旨로 온다."
    },
    {
      "id": "panseo",
      "slot": "관제·판서",
      "evidence_type": "structural",
      "left": "判$",
      "right": "^書",
      "run": [
        1,
        1
      ],
      "candidates": [
        "書"
      ],
      "strength": "medium",
      "basis": "判書 — 판서."
    },
    {
      "id": "champan",
      "slot": "관제·참판",
      "evidence_type": "structural",
      "left": "參$",
      "right": "^(判|議)",
      "run": [
        1,
        1
      ],
      "candidates": [
        "判",
        "議"
      ],
      "strength": "low",
      "basis": "參判·參議 — 參 뒤에 判(참판)·議(참의)가 온다."
    },
    {
      "id": "dangsang",
      "slot": "관제·당상",
      "evidence_type": "structural",
      "left": "堂$",
      "right": "^(上|下)",
      "run": [
        1,
        1
      ],
      "candidates": [
        "上",
        "下"
      ],
      "strength": "low",
      "basis": "堂上·堂下 — 품계에 따른 당상관·당하관."
    },
    {
      "id": "yukjo-rev",
      "slot": "관제·육조",
      "evidence_type": "structural",
      "left": "(吏|戶|禮|兵|刑|工)$",
      "right": "^曹",
      "run": [
        1,
        1
      ],
      "candidates": [
        "曹"
      ],
      "strength": "low",
      "basis": "吏曹·戶曹·禮曹·兵曹·刑曹·工曹 — 六曹의 앞 글자가 남으면 뒤는 曹."
    },
    {
      "id": "gyeongyeon",
      "slot": "관제·경연",
      "evidence_type": "structural",
      "left": "經$",
      "right": "^筵",
      "run": [
        1,
        1
      ],
      "candidates": [
        "筵"
      ],
      "strength": "medium",
      "basis": "經筵 — 경연."
    },
    {
      "id": "chunchugwan",
      "slot": "관제·춘추관",
      "evidence_type": "structural",
      "left": "春$",
      "right": "^秋",
      "run": [
        1,
        1
      ],
      "candidates": [
        "秋"
      ],
      "strength": "medium",
      "basis": "春秋館 — 춘추관 정형."
    },
    {
      "id": "chunchugwan2",
      "slot": "관제·춘추관",
      "evidence_type": "structural",
      "left": "春秋$",
      "right": "^館",
      "run": [
        1,
        1
      ],
      "candidates": [
        "館"
      ],
      "strength": "medium",
      "basis": "春秋□ — 춘추관의 끝 글자."
    },
    {
      "id": "noneo-seup",
      "slot": "경전·논어",
      "evidence_type": "citation",
      "left": "時$",
      "right": "^之",
      "run": [
        1,
        1
      ],
      "candidates": [
        "習"
      ],
      "strength": "medium",
      "basis": "學而時習之 — 論語 學而. 時□之면 習."
    },
    {
      "id": "myeongdeok",
      "slot": "경전·대학",
      "evidence_type": "citation",
      "left": "在明$",
      "right": "^德",
      "run": [
        1,
        1
      ],
      "candidates": [
        "德"
      ],
      "strength": "medium",
      "basis": "在明明德 — 大學 經一章."
    },
    {
      "id": "jungyong",
      "slot": "경전·중용",
      "evidence_type": "citation",
      "left": "中$",
      "right": "^庸",
      "run": [
        1,
        1
      ],
      "candidates": [
        "庸"
      ],
      "strength": "low",
      "basis": "中庸 — 中□庸이면 庸."
    },
    {
      "id": "saseo",
      "slot": "경전·사서",
      "evidence_type": "citation",
      "left": "四$",
      "right": "^書",
      "run": [
        1,
        1
      ],
      "candidates": [
        "書"
      ],
      "strength": "low",
      "basis": "四書 — 사서."
    },
    {
      "id": "ini",
      "slot": "경전·인의",
      "evidence_type": "citation",
      "left": "仁$",
      "right": "^義",
      "run": [
        1,
        1
      ],
      "candidates": [
        "義"
      ],
      "strength": "low",
      "basis": "仁義 — 인의."
    },
    {
      "id": "cheonji",
      "slot": "경전·천지",
      "evidence_type": "citation",
      "left": "天$",
      "right": "^地",
      "run": [
        1,
        1
      ],
      "candidates": [
        "地"
      ],
      "strength": "low",
      "basis": "天地 — 천지."
    },
    {
      "id": "cheonjamun",
      "slot": "경전·천자문",
      "evidence_type": "citation",
      "left": "天地玄$",
      "right": "^黃",
      "run": [
        1,
        1
      ],
      "candidates": [
        "黃"
      ],
      "strength": "high",
      "basis": "天地玄黃 — 千字文 첫 구절."
    },
    {
      "id": "donusu",
      "slot": "투식·간찰 말미",
      "evidence_type": "structural",
      "left": "頓$",
      "right": "^首",
      "run": [
        1,
        1
      ],
      "candidates": [
        "首"
      ],
      "strength": "medium",
      "basis": "頓首 — 간찰 말미의 정형."
    },
    {
      "id": "baekbae",
      "slot": "투식·간찰 말미",
      "evidence_type": "structural",
      "left": "百$",
      "right": "^拜",
      "run": [
        1,
        1
      ],
      "candidates": [
        "拜"
      ],
      "strength": "medium",
      "basis": "百拜 — 거듭 절하는 정형."
    },
    {
      "id": "gamchi",
      "slot": "투식·소지",
      "evidence_type": "structural",
      "left": "敢$",
      "right": "^此",
      "run": [
        1,
        1
      ],
      "candidates": [
        "此"
      ],
      "strength": "medium",
      "basis": "敢此 — 소지·발괄의 정형(감히 이에)."
    },
    {
      "id": "jeonryeong",
      "slot": "투식·전령",
      "evidence_type": "structural",
      "left": "傳$",
      "right": "^令",
      "run": [
        1,
        1
      ],
      "candidates": [
        "令"
      ],
      "strength": "medium",
      "basis": "傳令 — 전령의 머리."
    },
    {
      "id": "yuji",
      "slot": "투식·유지",
      "evidence_type": "structural",
      "left": "諭$",
      "right": "^旨",
      "run": [
        1,
        1
      ],
      "candidates": [
        "旨"
      ],
      "strength": "medium",
      "basis": "諭旨 — 유지(임금의 분부)."
    },
    {
      "id": "gyoji",
      "slot": "투식·교지",
      "evidence_type": "structural",
      "left": "敎$",
      "right": "^旨",
      "run": [
        1,
        1
      ],
      "candidates": [
        "旨"
      ],
      "strength": "medium",
      "basis": "敎旨 — 교지."
    },
    {
      "id": "chajeong",
      "slot": "투식·차첩",
      "evidence_type": "structural",
      "left": "差$",
      "right": "^定",
      "run": [
        1,
        1
      ],
      "candidates": [
        "定"
      ],
      "strength": "medium",
      "basis": "差定 — 차정(임명). 差帖·傳令에 온다."
    },
    {
      "id": "sangseo",
      "slot": "투식·상서",
      "evidence_type": "structural",
      "left": "上$",
      "right": "^書",
      "run": [
        1,
        1
      ],
      "candidates": [
        "書"
      ],
      "strength": "low",
      "basis": "上書 — 상서."
    },
    {
      "id": "gosin-beopjeon",
      "slot": "관직·고신 근거",
      "evidence_type": "structural",
      "left": "依法$",
      "right": "^臣追贈",
      "run": [
        1,
        3
      ],
      "candidates": [
        "典"
      ],
      "strength": "low",
      "basis": "告身·敎旨의 작은 글씨 근거는 '依法典追贈'(법전에 따라 추증한다)로 시작한다 — 같은 코퍼스의 고신·교지 10곳(EP.08#6 依法典從夫職 · EP.09#4 등)."
    },
    {
      "id": "seong-gyeong",
      "slot": "경전·상용구",
      "evidence_type": "citation",
      "left": "以至於$",
      "right": "^經賢傳",
      "run": [
        1,
        1
      ],
      "candidates": [
        "聖"
      ],
      "strength": "medium",
      "basis": "聖經賢傳(성경현전) — 성인의 경전과 현인의 전기. 표준국어대사전·한국민족문화대백과(이언적)에 오르는 유학 상용구."
    },
    {
      "id": "mak-ga",
      "slot": "문어 정형",
      "evidence_type": "structural",
      "left": "莫$",
      "right": "^支",
      "run": [
        1,
        1
      ],
      "candidates": [
        "可"
      ],
      "strength": "low",
      "basis": "莫可~ — '더 이상 ~할 수 없다'. 莫可는 붙여 쓰는 부정 정형(莫可支·莫可收拾·莫可支保)."
    },
    {
      "id": "jin-mil",
      "slot": "어휘 정형",
      "evidence_type": "structural",
      "left": "縝\\(\\?\\)$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "密"
      ],
      "strength": "low",
      "basis": "縝密(진밀) — 빽빽하고 곱다. 縝은 密과만 붙어 쓰는 글자다."
    },
    {
      "id": "su-sang",
      "slot": "한시 대구",
      "evidence_type": "citation",
      "left": "鬚雪鬢$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "霜"
      ],
      "strength": "low",
      "basis": "鬚雪鬢霜(수염은 눈, 귀밑머리는 서리) — 노년을 이르는 雪/霜 대구. 짝줄 '赤花黃葉'과도 짜인다."
    },
    {
      "id": "wi-jang-hu",
      "slot": "투식·위장",
      "evidence_type": "idiom",
      "left": "哀$",
      "right": "^違常",
      "run": [
        1,
        1
      ],
      "candidates": [
        "候"
      ],
      "strength": "low",
      "types": [
        "간찰",
        "편지",
        "언간",
        "왕복서간",
        "위장"
      ],
      "basis": "哀候 — 상중인 이의 안부. 위장(慰狀)에서 '哀候違常'(상중 안부가 평상과 다르다)으로 쓴다."
    },
    {
      "id": "gomoek-deung",
      "slot": "이두 연결",
      "evidence_type": "structural",
      "left": "白乎$",
      "right": "^今日",
      "run": [
        1,
        1
      ],
      "candidates": [
        "等",
        "亦"
      ],
      "strength": "low",
      "basis": "白乎等(…하므로)·白乎亦(…하되) — 공문 이두의 연결 어미. 같은 코퍼스에 白乎等以·白乎亦이 7곳."
    },
    {
      "id": "andong-gim",
      "slot": "본관",
      "evidence_type": "structural",
      "right": "^동김씨",
      "run": [
        1,
        1
      ],
      "candidates": [
        "安"
      ],
      "strength": "low",
      "basis": "安東金氏 — 표지에 한글 '안동김씨'와 한자 '安東金氏'를 나란히 적었다(노가재 김창업 집안의 본관)."
    },
    {
      "id": "seungcha",
      "slot": "관직·인사",
      "evidence_type": "structural",
      "left": "陞\\(\\?\\)$",
      "right": "^本",
      "run": [
        1,
        1
      ],
      "candidates": [
        "差"
      ],
      "strength": "low",
      "basis": "陞差(승차) — 품계를 올려 임명함. '把總陞差 本官中差定'처럼 군영 인사 문구에 온다."
    },
    {
      "id": "usaeng",
      "slot": "투식·자기칭",
      "evidence_type": "idiom",
      "left": "愚$",
      "right": "^은",
      "run": [
        1,
        1
      ],
      "candidates": [
        "生",
        "弟"
      ],
      "strength": "low",
      "basis": "愚生(아랫사람이 윗사람에게)·愚弟(벗 사이) — 간찰의 자기칭 정형 두 가지."
    },
    {
      "id": "yanggi-sang",
      "slot": "같은 글 반복",
      "evidence_type": "structural",
      "left": "陽氣之或$",
      "run": [
        1,
        1
      ],
      "candidates": [
        "傷"
      ],
      "strength": "low",
      "basis": "같은 답안 앞단에 '蓋念念之惟恐其或傷兮'가 있어 或傷으로 짝을 이룬다 — 한 글 안의 반복(병렬 근거)."
    },
    {
      "id": "jangsa-bangwi",
      "slot": "택일 방위",
      "evidence_type": "structural",
      "left": "先破$",
      "right": "^方",
      "run": [
        1,
        1
      ],
      "candidates": [
        "子",
        "丑",
        "寅",
        "卯",
        "辰",
        "巳",
        "午",
        "未",
        "申",
        "酉",
        "戌",
        "亥"
      ],
      "strength": "medium",
      "basis": "葬事擇日記의 '先破□方'은 땅을 처음 파는 방위 — 12지 폐쇄집합. 같은 집안 택일기 EP.149#3에 '先破酉 出柩午時 酉方'."
    },
    {
      "id": "hyojeong-huwanghu",
      "slot": "호칭·시호",
      "evidence_type": "structural",
      "left": "孝定$",
      "right_contains": [
        "祔太廟"
      ],
      "run": [
        1,
        1
      ],
      "candidates": [
        "王"
      ],
      "strength": "low",
      "basis": "효정왕후(孝定王后) — 1904년 서거 당시 시호. 1908년 순종 때 孝定成皇后로 추존되므로 1906년 문서는 孝定王后로 쓴다(한국민족문화대백과)."
    }
  ],
  "citations": [
    {
      "text": "君子之道 造端乎夫婦",
      "source": "中庸 12장",
      "variants": [
        "道之造端 在乎夫婦"
      ]
    },
    {
      "text": "昏禮者 禮之本也",
      "source": "禮記 昏義",
      "variants": [
        "昏禮者 禮之本"
      ]
    },
    {
      "text": "積善之家 必有餘慶",
      "source": "周易 坤卦 文言",
      "variants": []
    },
    {
      "text": "學而時習之 不亦說乎",
      "source": "論語 學而",
      "variants": []
    },
    {
      "text": "老吾老以及人之老 幼吾幼以及人之幼",
      "source": "孟子 梁惠王上",
      "variants": []
    },
    {
      "text": "修身齊家治國平天下",
      "source": "大學 經一章",
      "variants": [
        "修身齊家治國"
      ]
    },
    {
      "text": "天地玄黃 宇宙洪荒",
      "source": "千字文",
      "variants": []
    },
    {
      "text": "夙興夜寐 毋忝爾所生",
      "source": "詩經 小雅 小明",
      "variants": []
    },
    {
      "text": "兒郞偉拋樑東",
      "source": "상량문 정형구",
      "variants": [
        "兒郎偉拋樑東"
      ]
    },
    {
      "text": "維歲次",
      "source": "제문·축문 정형",
      "variants": []
    },
    {
      "text": "在明明德 在親民",
      "source": "大學 經一章",
      "variants": [
        "在明明德"
      ]
    },
    {
      "text": "天命之謂性 率性之謂道",
      "source": "中庸 1장",
      "variants": [
        "率性之謂道"
      ]
    },
    {
      "text": "學而時習之",
      "source": "論語 學而",
      "variants": []
    }
  ]
}
```
<!-- RULES-JSON-END -->
