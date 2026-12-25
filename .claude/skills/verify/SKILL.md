---
name: verify
description: "archive-tools 변경이 실제로 동작하는지 E2E로 확인한다. 정적 검증 → next build → 로컬 next start → MCP 엔드포인트 실호출 → 수치 목표 비교. 테스트·타입 검사만으로 통과라고 말하지 않는다."
---

# verify — 실제로 돌려서 확인한다

`archive-tools` 변경을 끝냈다고 말하기 전에 이 스킬을 쓴다. 절차와 수치는 같은 폴더의 `verify.recipe.json` 에 있다.

## 규칙

1. 레시피의 `build` → `launch` → `checks` 순서대로 **실제로 실행**한다. 단위 테스트 · 타입 검사만으로 대신하지 않는다.
2. 한 번에 돌리려면: `python3 <툴킷>/skills/agentic-repo-standard/scripts/repo_standard.py run --project .`
   - 이 저장소는 Node 가 PATH 에 없으면 `$HOME/.node/node-*/bin` 을 먼저 찾는다(레시피 명령에 넣어 두었다).
   - CI(GitHub Actions)의 `mcp` 워크플로가 같은 단계를 돈다: 데이터셋 재현 → `ci-verify` → `next build` → `next start -p 3111` → `verify_endpoint.py --skip-live`.
3. **건너뜀(skip)은 통과가 아니다.** 서버가 안 떴거나 확인을 못 했으면 FAIL 로 보고한다. `skip_policy` 는 `fail` 이다.
4. `budgets` 의 숫자 목표(`ready_ms` 15000)를 넘으면 FAIL 이다. 못 잰 목표(`ci_p90_minutes`)는 `unmeasured_budgets` 에 «못 쟀다» 고 적고 통과로 세지 않는다.
5. 실패하면 고치고 `checks` 를 다시 돌린다. 결과는 `verify-report.json` · `verify-report.md` 에 남는다.

## 수동으로 확인할 때 (로컬)

```bash
export PATH="$HOME/.node/$(ls "$HOME/.node" 2>/dev/null | head -1)/bin:$PATH"
node mcp/scripts/ci-verify.mjs                       # 정적 63항목
cd mcp && npm run build && npx next start -p 3111    # 서버(다른 터미널)
cd .. && python3 mcp/scripts/verify_endpoint.py --url http://127.0.0.1:3111/api/mcp --repeat 3 --skip-live   # 60/60
node mcp/scripts/client-check.mjs http://127.0.0.1:3111/api/mcp                                              # SDK 클라이언트
```

- `--skip-live` 는 한국고문서자료관 실시간 호출(`aks_*`)을 뺀다 — CI 에서도 실시간 점검은 `continue-on-error` 다.
- 실시간 호출 · 배포 왕복(운영 `https://archive-tools.archives.ai.kr/api/mcp`)은 이 레시피 밖이다(네트워크 상태에 따라 달라진다).
- 데이터셋 재현(`python3 mcp/scripts/build_dataset.py`, pillow 필요 · `examples/` 전체 필요)은 CI `mcp` 잡이 한다.
- `examples/` 가 sparse 클론에서 빠져 있으면 `ci-verify` 가 `examples/analysis-data.json` 을 못 찾는다 — `git sparse-checkout add examples/analysis-data.json` 로 그 한 파일만 받는다(전체 `examples/` 는 GitHub promisor fetch 413 으로 한 번에 못 받는다).

## 수치 목표

`budgets` 는 레시피를 고칠 때만 바꾼다. 바꾸면 이유를 한 줄 적는다.

- `ready_ms` 15000 — `next start` 기동 → `GET /` 200 까지. 실측은 `verify-report.md`.
- `ci_p90_minutes` 4 — CI `mcp` 잡의 최근 실측(약 70초)에 여유를 둔 값. 레시피가 직접 재지 않으므로 `unmeasured_budgets` 에 남는다.
