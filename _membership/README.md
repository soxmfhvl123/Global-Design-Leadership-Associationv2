# GDLA 회원증 메일 자동 발송 — 설정 가이드

입금이 확인된 회원에게 **환영 메일 + 회원증(PNG)** 이 자동으로 나가게 하는 설정이에요.
운영진이 하는 일은 응답 시트에서 **체크박스 하나 누르기**뿐입니다.

> 이 폴더(`_membership/`)는 웹사이트에 올라가지 않아요(밑줄로 시작하는 폴더는 사이트 빌드에서 빠져요).

---

## 어떻게 돌아가나요

1. 신청자가 Join 페이지의 **Go to form** 으로 Google Form 작성 → 응답 시트에 한 줄 추가
2. 신청자가 회비 입금 후 이체 화면을 membership@ 으로 메일 전송
3. 운영진이 입금을 확인하고, 응답 시트에서 그 사람 줄의 **`입금확인`** 체크박스를 누름
4. 몇 초 안에 자동으로:
   - **Member ID** 발급 — `2026-0001`, `2026-0002` … (연도별로 1부터, 절대 겹치지 않음)
   - **Valid until** — 입금 확인일로부터 1년 (예: 2026년 12월 7일 확인 → December 6, 2027)
   - 회원증 PNG 생성 (이름·Member ID·유효기간 자동 입력)
   - 환영 메일 발송 (제목 *Welcome to the Global Design Leadership Association*, 회원증 첨부)
   - 시트에 Member ID / Valid until / 발송 시각 기록

- 이름·이메일은 Form에 입력한 값이 그대로 들어가요. 영문/한국어 질문 모두 자동으로 찾아요
  (`First Name` + `Last Name` 은 "Cathy Lee" 처럼 합쳐서, 한국어 `성` + `이름` 은 "이연주" 처럼 붙여서 넣어요. 이메일은 제목에 `Email`/`이메일`이 들어간 질문에서 가져와요).
- 이미 Member ID가 있는 줄은 체크박스를 다시 눌러도 **두 번 발송되지 않아요**.
- 오류가 나면 `메일 발송` 칸에 이유가 적혀요.

---

## 최초 설정 (약 10분, 한 번만)

**membership@globaldesignleadership.org 계정(또는 메일을 보낼 Google 계정)으로 로그인한 상태에서** 진행하세요.
메일은 이 계정 이름으로 발송됩니다.

### 1. Form 응답을 시트로 연결
Google Form 편집 화면 → **응답** 탭 → **Sheets에 연결** → 새 스프레드시트 만들기.

### 2. 회원증 템플릿 올리기
1. 이 폴더의 `membership-card-template.pptx` 를 Google Drive에 업로드
2. 업로드한 파일을 열고 **파일 → Google Slides로 저장**
3. 열린 Slides 주소에서 ID를 복사해 두기
   `https://docs.google.com/presentation/d/`**`여기가_ID`**`/edit`
4. 디자인은 이 Slides에서 자유롭게 고쳐도 돼요. 단, `{{NAME}}`, `{{MEMBER_ID}}`, `{{VALID_UNTIL}}` 글자는 지우지 말고 그대로 두세요(이 자리에 회원 정보가 들어가요).
   - 폰트가 Instrument Sans로 안 보이면 Slides 상단 폰트 메뉴 → *글꼴 더보기* 에서 Instrument Sans 추가

### 3. 스크립트 넣기
1. 1번에서 만든 응답 시트 열기 → **확장 프로그램 → Apps Script**
2. 기본으로 있는 코드를 모두 지우고 `Code.gs` 내용을 통째로 붙여넣기
3. 맨 위 `CONFIG` 의 `CARD_TEMPLATE_ID: 'PASTE_TEMPLATE_ID_HERE'` 를 2번에서 복사한 ID로 바꾸기
4. 저장(💾)

### 4. 실행 준비
1. 응답 시트를 새로고침 → 메뉴에 **GDLA 회원** 이 생겨요
2. **GDLA 회원 → 최초 설정 (1회)** 실행
3. 권한 요청이 뜨면 계정 선택 → *고급* → *(안전하지 않음)으로 이동* → **허용**
   (본인이 만든 스크립트라 Google이 이렇게 확인을 받아요. 시트·Drive·Slides·Gmail 권한이 필요해요)
4. 시트 오른쪽에 `입금확인`(체크박스) · `Member ID` · `Valid until` · `메일 발송` 열이 생기면 완료

### 5. 테스트
- **GDLA 회원 → 회원증 미리보기 (내 메일로)** — 예시(Cathy Lee / 2026-0001)로 메일과 회원증이 본인에게 와요. 디자인을 여기서 확인하세요.
- 실제 흐름 테스트: Form에 본인 이메일로 한 번 신청 → 시트에서 `입금확인` 체크 → 메일 도착 확인 → 확인 후 그 테스트 줄은 삭제

---

## 평소 사용법
- 입금 확인 → 그 줄의 **`입금확인`** 체크. 끝.
- 다시 보내야 할 때(메일 주소 수정 등): 그 줄을 선택 → **GDLA 회원 → 선택한 행 회원증 다시 보내기** (같은 Member ID로 재발송)

## 알아두기
- **보내는 주소:** 스크립트를 넣은 계정으로 발송돼요. 다른 계정에서 설정했다면, 그 계정 Gmail의 *설정 → 계정 → 다른 주소에서 메일 보내기* 에 membership@globaldesignleadership.org 를 추가해 두면 그 주소로 나가요. 답장은 항상 membership@ 으로 오게 설정돼 있어요.
- **하루 발송 한도:** 일반 Gmail 하루 100통, Google Workspace 1,500통.
- **한국어 이름:** 회원증 폰트(Instrument Sans)에 한글이 없어서 한글 이름은 Slides 기본 한글 폰트로 표시돼요. 신경 쓰이면 템플릿의 `{{NAME}}` 칸 폰트를 Noto Sans KR 등으로 바꾸세요.
- **Member ID 규칙**을 바꾸고 싶으면 `Code.gs` 의 `nextMemberId_` 를, 유효기간 규칙은 `processRow_` 의 `until` 계산을 고치면 돼요.
