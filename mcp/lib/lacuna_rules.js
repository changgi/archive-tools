// 자동 생성 파일 — 손으로 고치지 마세요.
// 원본: plugins/lacuna-inference/skills/lacuna-inference/references/patterns.md (RULES-JSON 블록)
// 다시 만들기: python3 mcp/scripts/sync_lacuna_rules.py   ·   대조만: --check
export const LACUNA_PATTERNS = {
  "version": "1.1.0",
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
    }
  ]
};
