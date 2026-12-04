// 자동 생성 파일 — 손으로 고치지 마세요.
// 원본: plugins/lacuna-inference/skills/lacuna-inference/references/patterns.md (RULES-JSON 블록)
// 다시 만들기: python3 mcp/scripts/sync_lacuna_rules.py   ·   대조만: --check
export const LACUNA_PATTERNS = {
  "version": "1.7.0",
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
      "candidates_by_left": {
        "初": [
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
        "十": [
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
        "廿": [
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
        "卅": [
          "一",
          "二",
          "三",
          "四",
          "五",
          "六",
          "七",
          "八",
          "九"
        ]
      },
      "strength": "low",
      "basis": "初 뒤는 초하루~초열흘(一~十). 十·二十·三十·廿·卅 뒤는 한 자리가 남을 때 一~九만 온다 — 十을 넣으면 十十·二十十이 되어 날짜가 되지 않는다(v1.4.0)."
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
    },
    {
      "id": "gyeon-gil",
      "slot": "택일 투식",
      "evidence_type": "idiom",
      "right": "^吉",
      "run": [
        1,
        1
      ],
      "types": [
        "혼례택일기",
        "장사택일기",
        "성조택일기",
        "입댁택일기"
      ],
      "candidates": [
        "涓"
      ],
      "strength": "low",
      "basis": "擇日記의 투식 '涓吉'(날을 가려 길일을 정함) — 같은 문서 다른 줄에 涓吉이 완전한 형태로 적혀 있다(EP.148#2 四月初三日 行禮 涓吉 ↔ □吉). 택일기 4종 문서에서만 쓴다."
    },
    {
      "id": "trans-gye",
      "slot": "경계",
      "evidence_type": "translation",
      "left": "植松$",
      "right": "界",
      "run": [
        1,
        1
      ],
      "candidates": [
        "爲"
      ],
      "types": [
        "소지"
      ],
      "ko_contains": [
        "경계로 삼"
      ],
      "strength": "low",
      "basis": "국역이 '소나무를 심어 경계로 삼게 했으나'로 옮긴 자리 — 이두 '爲界'(경계로 삼다). 같은 문서에서 '경계를 정하자'고 한 定界 쪽 말과 갈린다."
    },
    {
      "id": "trans-relapse",
      "slot": "서식",
      "evidence_type": "translation",
      "left": "猝然$",
      "right": "發",
      "run": [
        1,
        1
      ],
      "candidates": [
        "復"
      ],
      "types": [
        "정사"
      ],
      "ko_contains": [
        "도져"
      ],
      "strength": "low",
      "basis": "국역이 '본래 앓던 오랜 병이 갑자기 도져'로 옮긴 자리 — 병이 다시 일어남은 '復發'(도지다). 원문 이미지로 확인하기 전에는 확정하지 않는다."
    },
    {
      "id": "trans-grain",
      "slot": "서식",
      "evidence_type": "translation",
      "left": "流離$",
      "right": "粮",
      "run": [
        1,
        1
      ],
      "candidates": [
        "絶"
      ],
      "types": [
        "소지"
      ],
      "ko_contains": [
        "양식이 떨어",
        "양식이 끊"
      ],
      "strength": "low",
      "basis": "국역 '달아나 떠돌다가 양식이 떨어져', 해제 '양식이 끊어져' — '絶粮'(양식이 끊김)의 정형."
    },
    {
      "id": "trans-review",
      "slot": "서식",
      "evidence_type": "translation",
      "left": "推考$",
      "right": "還給",
      "run": [
        1,
        1
      ],
      "candidates": [
        "後"
      ],
      "types": [
        "소지"
      ],
      "ko_contains": [
        "돌려주"
      ],
      "strength": "low",
      "basis": "입안 처분의 이두 '推考後還給'(조사한 뒤 돌려줌) — 국역도 '살펴 돌려주고'로 옮겼다."
    },
    {
      "id": "trans-conduct",
      "slot": "서식",
      "evidence_type": "translation",
      "left": "忠孝之$",
      "right": "行",
      "run": [
        1,
        1
      ],
      "candidates": [
        "實",
        "德"
      ],
      "types": [
        "계초"
      ],
      "ko_contains": [
        "행실"
      ],
      "strength": "low",
      "basis": "국역이 '충효의 행실에 통달하여'로 옮긴 자리 — '實行'(행실) 또는 '德行'. 둘을 함께 내고 어느 쪽도 확정하지 않는다."
    },
    {
      "id": "trans-yuseo",
      "slot": "서식",
      "evidence_type": "translation",
      "left": "獨斷處$",
      "right": "\\[置之事",
      "run": [
        1,
        2
      ],
      "candidates": [
        "置之"
      ],
      "types": [
        "유서"
      ],
      "ko_contains": [
        "서식으로 보충"
      ],
      "strength": "low",
      "basis": "유서 정형 '予與卿獨斷處置之事' — 해제가 '끝부분은 서식으로 보충해 [ ]로 표시'라 밝혔고, 빈칸 바로 뒤 보충이 置之事다."
    },
    {
      "id": "trans-pursue",
      "slot": "서식",
      "evidence_type": "translation",
      "left": "奴婢乙良$",
      "right": "捉者",
      "run": [
        1,
        1
      ],
      "candidates": [
        "現"
      ],
      "types": [
        "화회문기"
      ],
      "ko_contains": [
        "찾아낸"
      ],
      "strength": "low",
      "basis": "국역 '노비는 찾아낸 사람이 먼저 한 명을' — '現捉'(그 자리에서 찾아냄)의 現. 분재기 이두의 정형."
    },
    {
      "id": "trans-truth",
      "slot": "서식",
      "evidence_type": "translation",
      "left": "爲白去乎$",
      "right": "死眞僞",
      "run": [
        1,
        1
      ],
      "candidates": [
        "其",
        "幾"
      ],
      "types": [
        "소지"
      ],
      "ko_contains": [
        "진위"
      ],
      "strength": "low",
      "basis": "국역이 '[죽게 되었던 사정의] 진위는'으로 옮긴 자리 — '其死眞僞'(그 죽음의 진위) 또는 '幾死'(거의 죽음). 둘을 내고 확정하지 않는다."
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
};
