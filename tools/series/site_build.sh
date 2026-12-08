# 예시 사이트 다시 만들기(순서 중요) → 점검 → 기록 꾸러미
#   bash tools/series/site_build.sh
set -e
CODE="$(cd "$(dirname "$0")" && pwd)"; REPO="${SERIES_REPO:-$(cd "$CODE/../.." && pwd)}"
S="$REPO/plugins/aks-archive-harvester/skills/aks-archive-harvester/scripts"
for s in gallery readme_ex analysis_build about_build share_apply seo_apply a11y_apply a11y_all compare_link en_build readme_stats; do
  echo "· $s"; python3 "$CODE/$s.py" | tail -1
done
echo "· media_offload"; python3 "$CODE/media_offload.py"
python3 "$S/studio.py" audit --in "$REPO/examples" --exclude tutorial --fail-on date,quote | tail -2
python3 "$CODE/record_build.py"
echo "· iiif_build (record.json 다음)"; python3 "$CODE/iiif_build.py" | tail -1
echo "· milestone_build"; python3 "$CODE/milestone_build.py" | tail -1
echo "· museum_build"; python3 "$CODE/museum_build.py" | tail -1
echo "· standards_apply (예시 최상위 17쪽 표준 — 터치 44px · theme-color · 본문 16px · 머리글 위계 · 바닥글)"; python3 "$CODE/standards_apply.py" | tail -1
echo "· episode_standards (편 하위 203편 × 3쪽 — 위계 · 바닥글 · 44px · reduced-motion · <img> 크기 · 공유 카드)"; python3 "$CODE/episode_standards.py" | tail -1
echo "· museum_standards (가상 전시관 h1·바닥글·44px — 생성기 템플릿에도 같은 규칙)"; python3 "$CODE/museum_standards.py" | tail -1
echo "· gallery_index (편 폴더 입구 — …/examples/<편>/ → exhibit.html)"; python3 "$CODE/gallery_index.py" | tail -1
python3 "$REPO/tools/check_links.py" --all | tail -1
