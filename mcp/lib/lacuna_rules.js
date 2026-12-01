// 자동 생성 파일 — 손으로 고치지 마세요.
// 원본: plugins/lacuna-inference/skills/lacuna-inference/references/patterns.md (RULES-JSON 블록)
// 다시 만들기: python3 mcp/scripts/sync_lacuna_rules.py   ·   대조만: --check
export const LACUNA_PATTERNS = {
  "version": "1.0.0",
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
      "basis": "간찰 첫머리 伏惟·伏承·伏想·伏乞·伏望·伏以. 伏惟가 가장 흔하다."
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
      "basis": "□惟는 伏惟. 서간 첫머리 정형."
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
      "basis": "간찰 말미 謹拜·謹啓·謹言·謹封. 謹拜가 가장 흔하다."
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
      "basis": "□拜는 謹拜. 이름 뒤에 붙는 말미 정형."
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
      "basis": "소지 본문 右謹言·右謹陳. 言이 가장 흔하다."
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
