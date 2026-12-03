# 최우선 규칙

**모든 작업 전 반드시 `docs/SPEC_V2.md`를 읽고 규칙·수치·제약을 엄격히 준수할 것. 조합 시스템·타일 그리드·상단 웹앱 탭은 절대 사용하지 말 것.**

---

@AGENTS.md

## 배포

"배포해줘"라고 하면 확인을 묻지 말고 끝까지 진행한다:

1. 변경 사항을 커밋하고 작업 브랜치에 푸시
2. 열린 PR이 없거나 기존 PR이 이미 머지됐으면 새 PR 생성
3. `gh api -X PUT repos/skywoodland/dungeon-maker/pulls/<번호>/merge -f merge_method=merge`로 main에 머지
4. Vercel의 main 배포가 성공했는지 확인하고, 배포 주소와 반영된 변경을 보고
