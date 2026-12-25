# 주간 유지보수 (WEEKLY_MAINTENANCE.md)

> 매주 한 번, 사람이 아니라 **에이전트가 돌려도 되는** 점검 목록. 결과는 숫자로 적는다(예: "ci-verify 63/63").
> 규칙: 읽고 재는 것만 자동으로 한다. **커밋 · 푸시 · 배포 · 삭제는 사람의 승인 뒤에** 한다.
> 최종 갱신: 2026-12-25

## 체크리스트

- [ ] **죽은 코드(dead code)** — 아무도 부르지 않는 `mcp/lib/*.js` · `mcp/scripts/*.mjs` · `plugins/**/scripts/*.py` 의 함수 · 파일과 줄 수 (`node --check` · `pyflakes` 로 문법 · 미사용 import 확인)
- [ ] **안 쓰는 의존성** — `mcp/package.json` 의 5개(mcp-handler · next · react · react-dom · zod)가 실제로 import 되는지, `npm outdated` 로 메이저 뒤처진 패키지 목록
- [ ] **불안정 테스트(flaky)** — `ci-verify` · `verify_endpoint --repeat 3` · `harness-golden` · `kakao-selftest` 를 3번 돌려 결과가 바뀌는지, 바뀌면 원인 한 줄
- [ ] **CI 시간** — `mcp`(데이터 재현 → ci-verify → build → 엔드포인트) · `selftest`(플러그인 3 OS × 2 판 · 사이트 · 접근성) · `deploy-prebuilt` 의 소요 시간과 지난주 대비 증감 (`gh run list`)
- [ ] **번들 · 저장소 용량** — `mcp/.next` 빌드 산출물 크기와 `mcp/data/curation.json` · `examples/` · 저장소에서 큰 파일 TOP 5
- [ ] **문서 최신화** — README · `mcp/README.md` · `mcp/VERIFICATION.md` · `docs/PRODUCT.md` · `DESIGN.md` · `docs/SECURITY.md` 의 숫자(문서 726 · 도구 17 · 60/60 · 33/33)와 명령이 코드와 맞나
- [ ] **의존성 · 보안** — `npm audit` · `pip-audit` 의 알려진 취약점, `presentation/files/private/` · `.env*` 가 추적되지 않는지, 비밀 키 패턴(`Secret Scanning` · `repo_standard.py lint` RS-10) 0건인지
- [ ] **남겨 둔 표시** — 코드의 `TODO` · `FIXME` · 임시 주석 개수와 지난주 대비 증감 (`grep -rn "TODO\|FIXME" mcp/lib mcp/scripts plugins tools`)
- [ ] **크래시 · 오류 로그** — 지난주 실패한 GitHub Actions 실행과 반복된 오류 상위 3개 (`gh run list --status failure`)
- [ ] **에이전틱 표준 게이트** — `repo_standard.py lint` 100.0 PASS · `run` PASS 인지 (실패하면 `verify-report.md` 의 `why` 를 그대로 적는다)

## 보고 형식

| 항목 | 지난주 | 이번 주 | 조치(했나 / 사람이 정할 것) |
|---|---|---|---|
| 예: ci-verify | 63/63 | 63/63 | 그대로 |
| 예: mcp/.next | 24 MB | 23 MB | 정리함 |
| 예: CI mcp 잡 | 70초 | 68초 | 그대로 |
