## 무엇을 바꿨나요

<!-- 한두 줄로. 제보 이슈가 있으면 #번호 (판독 고침 제보 등) -->

## 왜

<!-- 근거를 함께: 원본 사진의 몇째 줄, 자료 ID, 참고 자료. 법령·표준이 근거면 조문과 확인 날짜. -->

## 어떻게 확인했나요

- [ ] `python3 $S/selftest.py` (plugins 스크립트를 고쳤다면)
- [ ] `python3 tools/check_links.py --all` · `python3 tools/check_version.py`
- [ ] 판독·번역을 고쳤다면 `studio.py audit --in examples --exclude tutorial --fail-on date,quote`
- [ ] 배포 파일을 다시 만들었다면 `python3 tools/build_dist.py --check`
- [ ] 페이지를 고쳤다면 `node tools/check_a11y.js` (심각 0)

## 기억해 주세요

- 이미지 재사용은 **소장처 동의**가 필요합니다 — 이미지를 새로 넣지 않았는지 확인해 주세요([NOTICE.md](../NOTICE.md)).
- 못 읽은 글자는 `□`, 불확실한 글자는 `(?)`로, 추정은 추정이라고 밝힙니다.
- 자료관 서버 **동시 접속 수 기본값**을 올리지 않습니다.
- 보안 문제는 이 PR이 아니라 [SECURITY.md](../SECURITY.md)로 알려 주세요.
