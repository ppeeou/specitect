# 비슷한 도구에서 참고한 점

2026-12-27에 조사했다. 명세(YAML)에서 SVG를 만들고, CSS로 테마를 입히고, LLM 에이전트를 주 사용자로 삼는 조합을 널리 쓰이는 도구에서는 찾지 못했다. 가장 가까운 것은 drawthe.net과 awslabs/diagram-as-code다.

| 도구 | 장점 | Specitect에 반영한 것 |
|---|---|---|
| [Mermaid architecture](https://mermaid.js.org/syntax/architecture) | 그룹, 서비스, 연결이라는 단순한 모델. Iconify 팩으로 아이콘 20만 개 사용 | 같은 세 가지 요소. Iconify JSON을 아이콘 팩 형식으로 채택 |
| [D2](https://d2lang.com) | 중첩 컨테이너, 테마, 줄과 열이 있는 오류, 여러 레이아웃 엔진 | 중첩 그룹, 테마 겹쳐 쓰기, 줄·열 오류, ELK 레이아웃 |
| [Structurizr](https://docs.structurizr.com/as-code) | 모델과 표현의 분리. 태그로 스타일 지정. 검증과 조회를 제공하는 MCP 서버 | 명세에는 의미만, 모양은 테마. `tags`로 스타일 연결. MCP 서버는 로드맵 |
| [diagrams (mingrammer)](https://diagrams.mingrammer.com) | AWS, Azure, GCP, Kubernetes 아이콘을 기본 제공 | 아이콘 팩과 짧은 별칭(`aws:ecs`) |
| [awslabs/diagram-as-code](https://github.com/awslabs/diagram-as-code) | YAML 입력. 브라우저 없이 동작해 CI에 적합 | YAML 입력. Node만으로 SVG 생성 |
| [drawthe.net](https://github.com/mishews/drawthe.net) | YAML에서 SVG. 없는 아이콘과 겹치는 그룹을 알려줌 | 없는 아이콘 경고와 비슷한 이름 제안. 겹침은 테스트로 검사 |
| [LikeC4](https://likec4.dev) | 아키텍처를 코드로 관리하는 도구 모음 | 조사 부족. 뷰 기능을 설계할 때 다시 본다 |

## 다른 도구의 약점에서 얻은 방향

- Mermaid architecture는 아직 베타이고 배치를 제어하기 어렵다. 아이콘 팩은 실행 시점에 등록해야 해서 GitHub 같은 정적 렌더러에서는 나오지 않는다. → Specitect는 아이콘을 SVG 안에 넣어 어디서나 같은 그림이 나오게 한다.
- diagrams는 코드를 실행해야 하고 모양을 바꾸기 어렵다. → 명세는 데이터이고, 모양은 CSS다.
- 대부분의 도구는 오류를 한 번에 하나씩, 고치는 방법 없이 알려준다. → 모든 오류를 한 번에, 수정 힌트와 함께 알려준다.
- 대부분의 도구에서 글꼴 크기를 바꾸면 글자가 넘친다. → 크기 변수를 레이아웃이 읽고 다시 배치한다.

## 아직 반영하지 않은 것

- 하나의 모델에서 여러 뷰 만들기 (Structurizr, LikeC4)
- 자동 포맷터와 저장 시 다시 그리기 (D2)
- MCP 서버 (Structurizr)
- PNG, PDF 출력 (D2)
- 양방향 연결, 그룹에 직접 연결하기 (D2, Mermaid)
