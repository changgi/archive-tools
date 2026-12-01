#!/usr/bin/env python3
"""공유용 OG 카드(1200×630) 생성 — presentation/files/og-card.png

한지 · 먹 · 청자 · 아나모픽 3D 톤.

- 바탕: 먹빛 + 청자·호롱불 빛 + 한지 섬유
- 오른쪽: 3D 전시관(한옥 서원 복도) 장면 — 실제 presentation/gallery-3d.html 화면을 찍은 것
- 왼쪽: 제목 · 한 줄 소개 · 규모 · 실측 표시

실행:

    python3 presentation/files/make-og-card.py            # og-card.png
    python3 presentation/files/make-og-card.py --variant doc   # 문서 액자만 (비교용)

원본 그림(og-source-*.png)은 라이브 페이지를 브라우저로 열어 찍은 화면입니다.
다시 찍으려면: https://changgi.github.io/archive-tools/presentation/gallery-3d.html 에서
「전시관 입장」을 누르고 8초 뒤 화면을 캡처(1920×993).
"""
from __future__ import annotations

import math
import os
import random
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))

W, H = 1200, 630
PANEL_X = 726
PANEL_W = W - PANEL_X

INK = (7, 8, 11)
PAPER = (243, 235, 219)
GOLD = (224, 180, 120)
GOLD_DEEP = (168, 124, 70)
JADE = (138, 205, 187)
MUTED = (150, 141, 125)

FONT_CANDIDATES = {
    "serif": [
        os.path.join(HERE, "NotoSerifKR.ttf"),
        "/workspace/scratch/og/NotoSerifKR.ttf",
        "/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc",
    ],
    "sans": [
        "/workspace/.fonts/NotoSansKR-500.ttf",
        "/workspace/.fonts/NotoSansKR-400.ttf",
        "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf",
    ],
    "sans_bold": ["/workspace/.fonts/NotoSansKR-700.ttf"],
}


def font_path(kind: str, fallback: str | None = None) -> str:
    for p in FONT_CANDIDATES[kind]:
        if os.path.exists(p):
            return p
    if fallback:
        for p in FONT_CANDIDATES[fallback]:
            if os.path.exists(p):
                return p
    sys.exit(f"글꼴을 찾지 못했습니다: {kind}")


def serif(size: int, weight: str = "Bold") -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(font_path("serif"), size)
    try:
        f.set_variation_by_name(weight)
    except Exception:
        pass
    return f


def sans(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(font_path("sans_bold" if bold else "sans"), size)


def paper_texture(w: int, h: int, seed: int = 7) -> Image.Image:
    """한지 섬유 — 아주 옅은 결."""
    random.seed(seed)
    tex = Image.new("L", (w // 2, h // 2), 128)
    d = ImageDraw.Draw(tex)
    for _ in range(2400):
        x, y = random.uniform(0, w // 2), random.uniform(0, h // 2)
        ln = random.uniform(3, 24)
        a = random.uniform(0, math.pi)
        d.line([(x, y), (x + ln * math.cos(a), y + ln * math.sin(a))], fill=random.randint(114, 142), width=1)
    tex = tex.filter(ImageFilter.GaussianBlur(0.6)).resize((w, h), Image.BICUBIC)
    return tex


def glow_layer(size, center, radius, strength=70):
    w, h = size
    layer = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(layer)
    cx, cy = center
    steps = 26
    for i in range(steps, 0, -1):
        r = radius * i / steps
        v = int(strength * (1 - i / steps) ** 1.6)
        d.ellipse([cx - r, cy - r * 0.86, cx + r, cy + r * 0.86], fill=v)
    return layer.filter(ImageFilter.GaussianBlur(radius * 0.16))


def draw_tracked(draw, xy, text, font, fill, tracking=0.0):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + tracking


def cover(img: Image.Image, w: int, h: int, focus_x: float = 0.5, focus_y: float = 0.5) -> Image.Image:
    s = max(w / img.width, h / img.height)
    nw, nh = int(img.width * s + 0.5), int(img.height * s + 0.5)
    img = img.resize((nw, nh), Image.LANCZOS)
    left = int((nw - w) * focus_x)
    top = int((nh - h) * focus_y)
    return img.crop((left, top, left + w, top + h))


def shaped_shadow(size, radius=18):
    w, h = size
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rectangle([0, 0, w - 1, h - 1], fill=255)
    return mask.filter(ImageFilter.GaussianBlur(radius))


def build_panel(variant: str) -> Image.Image:
    if variant == "doc":
        src = os.path.join(HERE, "og-source-ep17.png")
        img = Image.open(src).convert("RGB")
        panel = cover(img, PANEL_W, H, 0.5, 0.42)
    else:
        src = os.path.join(HERE, "og-source-gallery-3d.png")
        img = Image.open(src).convert("RGB")
        img = img.crop((0, 66, img.width, img.height))  # 페이지 상단 내비게이션 줄은 뺀다
        panel = cover(img, PANEL_W, H, 0.42, 0.5)
        panel = Image.blend(panel, Image.new("RGB", panel.size, (26, 20, 15)), 0.18)
        if variant == "combo":
            doc = Image.open(os.path.join(HERE, "og-source-ep17.png")).convert("RGB")
            iw, ih = 210, 246
            inset = cover(doc, iw, ih, 0.5, 0.4)
            inset = Image.blend(inset, Image.new("RGB", (iw, ih), (20, 16, 12)), 0.12)
            frame = Image.new("RGB", (iw + 10, ih + 10), (14, 12, 10))
            frame.paste(inset, (5, 5))
            ImageDraw.Draw(frame).rectangle([1, 1, iw + 8, ih + 8], outline=GOLD_DEEP, width=1)
            sh = shaped_shadow(frame.size, 14).point(lambda v: int(v * 0.55))
            px, py = 34, H - ih - 74
            shadow = Image.new("RGB", frame.size, (0, 0, 0))
            panel.paste(shadow, (px + 4, py + 8), sh)
            panel.paste(frame, (px, py))
    return panel


def main() -> None:
    variant = "corridor"
    if "--variant" in sys.argv:
        variant = sys.argv[sys.argv.index("--variant") + 1]
    out_name = os.environ.get("OG_OUT", "og-card.png")

    card = Image.new("RGB", (W, H), INK)
    grad = Image.new("L", (1, H))
    for y in range(H):
        grad.putpixel((0, y), int(6 + 17 * (y / (H - 1)) ** 1.25))
    card = Image.composite(Image.new("RGB", (W, H), (23, 19, 15)), card, grad.resize((W, H)))

    for color, center, radius, strength in (
        ((30, 58, 62), (250, 96), 520, 44),
        ((118, 76, 34), (1010, 320), 640, 54),
    ):
        card = Image.composite(Image.new("RGB", (W, H), color), card, glow_layer((W, H), center, radius, strength))

    tex = paper_texture(W, H).convert("RGB")
    card = Image.blend(card, Image.composite(tex, card, Image.new("L", (W, H), 24)), 0.5)

    panel = build_panel(variant)
    card.paste(panel, (PANEL_X, 0))

    # 왼쪽으로 스며드는 먹 그라데이션
    fade_w = 230
    fade = Image.new("L", (fade_w, H))
    for x in range(fade_w):
        a = int(255 * (1 - x / (fade_w - 1)) ** 1.45)
        for y in range(H):
            fade.putpixel((x, y), a)
    card.paste(Image.new("RGB", (fade_w, H), INK), (PANEL_X, 0), fade)

    # 아래쪽 비네트 — 캡션이 읽히게
    shade = Image.new("L", (W, H), 0)
    sd = ImageDraw.Draw(shade)
    for y in range(H):
        t = max(0.0, (y - H * 0.52) / (H * 0.48))
        sd.line([(0, y), (W, y)], fill=int(92 * t ** 1.6))
    card.paste(Image.new("RGB", (W, H), (5, 5, 7)), (0, 0), shade)

    d = ImageDraw.Draw(card)

    # 오른쪽 그림 위 — 캡션 자리를 갈라 주는 금빛 가는 선
    d.line([(PANEL_X + 52, H - 104), (PANEL_X + 52 + 84, H - 104)], fill=(150, 112, 68), width=1)

    x0 = 82
    # 청자 인장
    seal = 46
    d.rectangle([x0, 74, x0 + seal, 74 + seal], outline=(92, 140, 132), width=1)
    sf = serif(27, "SemiBold")
    cw = d.textlength("文", font=sf)
    d.text((x0 + (seal - cw) / 2, 74 + (seal - 34) / 2 - 1), "文", font=sf, fill=JADE)

    # 킥커
    kf = sans(14)
    draw_tracked(d, (x0 + seal + 18, 86), "ARCHIVE TOOLS", kf, GOLD, 3.2)
    draw_tracked(d, (x0 + seal + 18, 107), "REMOTE MCP · 2026 비 마이 에이전트", kf, MUTED, 2.1)

    # 제목
    tf = serif(92, "Bold")
    d.text((x0 - 3, 146), "고문서", font=tf, fill=PAPER)
    d.text((x0 - 3, 242), "한 장", font=tf, fill=PAPER)
    d.ellipse([x0 + 226, 314, x0 + 238, 326], fill=JADE)  # 청자 점 — 문장 끝

    # 금빛 선
    d.line([(x0, 384), (x0 + 92, 384)], fill=GOLD, width=2)

    # 소개
    df = serif(26, "Light")
    d.text((x0, 404), "조선시대 고문서 726건을 한 장씩 읽고,", font=df, fill=(213, 203, 186))
    d.text((x0, 442), "판독 · 번역 · 해제 · 3D 전시를 붙였습니다.", font=df, fill=(213, 203, 186))

    # 규모
    draw_tracked(d, (x0, 500), "편 200   문서 726   소장처 131   도구 12종", sans(19), PAPER, 1.1)
    draw_tracked(d, (x0, 532), "실측 19/19 PASS · 응답 24KB 이내 · 같은 질문 같은 답", sans(15), JADE, 0.7)

    # 주소
    uf = sans(14)
    d.text((x0, 574), "changgi.github.io/archive-tools", font=uf, fill=(176, 165, 148))
    d.text((x0 + 296, 574), "archive-tools-mcp.vercel.app/api/mcp", font=uf, fill=(176, 165, 148))

    # 오른쪽 아래 캡션
    cf = serif(19, "Medium")
    cap_x = PANEL_X + 52
    cap_y = H - (250 if variant == "combo" else 88)
    d.text((cap_x, cap_y), "3D 전시관 · 한옥 서원 복도", font=cf, fill=(236, 224, 203))
    d.text((cap_x, cap_y + 25), "203편 · 726건을 걸어서 만난다", font=serif(17, "Light"), fill=(206, 192, 170))

    out = os.path.join(HERE, out_name) if not os.path.isabs(out_name) else out_name
    card.save(out, optimize=True)
    print("saved", out, card.size, "variant=", variant)


if __name__ == "__main__":
    main()
