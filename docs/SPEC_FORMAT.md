# 명세 포맷 (v1)

문법이 정해진 포맷만 받는다. 기획서 같은 자유 형식 문서는 사용자의 LLM이 `specitect guide`를 읽고 이 포맷으로 변환한다. 도구 자체는 LLM API를 호출하지 않는다.

파일명은 `*.specitect.yaml`. JSON도 받는다. 원본은 [schema.ts](../packages/specitect/src/schema.ts)이고, `specitect schema`로 JSON Schema를 얻는다.

```yaml
specitect: 1
title: 주문 서비스
direction: right
groups:
  - id: vpc
    label: VPC
    kind: network
nodes:
  - id: api
    label: 주문 API
    icon: aws:ecs
    group: vpc
    size: lg
  - id: db
    label: 주문 DB
    icon: aws:rds
    group: vpc
    tags: [critical]
edges:
  - from: api
    to: db
    label: 주문 저장
    kind: data
```

## 필드

| 위치 | 필드 | 필수 | 설명 |
|---|---|---|---|
| 최상위 | `specitect` | O | 포맷 버전. 항상 `1` |
| | `title` | O | 다이어그램 제목 |
| | `description` | | 시스템 설명 |
| | `direction` | | `right`(기본) 또는 `down` |
| | `groups`, `edges` | | 기본값은 빈 목록 |
| | `nodes` | O | 1개 이상 |
| groups | `id`, `label` | O | |
| | `kind` | | `boundary`(기본), `network`, `zone`, `cluster` |
| | `parent` | | 상위 그룹 id |
| | `icon` | | `팩:이름`. 라벨 옆에 표시 |
| | `description` | | 툴팁으로 표시 |
| | `tags` | | 테마가 참조할 태그 |
| nodes | `id`, `label` | O | |
| | `icon` | | `팩:이름`. 없으면 라벨만 있는 상자 |
| | `group` | | 속한 그룹 id |
| | `description` | | 툴팁으로 표시 |
| | `size` | | `sm`, `md`(기본), `lg`. 중요도에 따른 상대 크기 |
| | `tags` | | 테마가 참조할 태그. `critical`은 기본 테마가 강조 |
| edges | `from`, `to` | O | 노드 id. 요청을 시작하는 쪽에서 받는 쪽으로 |
| | `label` | | 오가는 내용 |
| | `kind` | | `sync`(기본), `async`, `data` |
| | `tags` | | 테마가 참조할 태그 |

명세에는 좌표, 픽셀 크기, 색상, 글꼴이 없다. 목록에 적은 순서가 그림에서의 순서에 반영된다.

## 검증 규칙

오류 (렌더링하지 않음):

- id와 태그는 `^[a-z][a-z0-9-]*$`. id는 그룹과 노드를 통틀어 유일하다.
- `group`, `parent`는 존재하는 그룹을, `from`, `to`는 존재하는 노드를 가리킨다. 연결선은 그룹에 직접 연결할 수 없다.
- 그룹의 `parent`는 순환하지 않는다.
- 정의되지 않은 필드는 허용하지 않는다.

경고 (렌더링함. `--strict`를 쓰면 실패 처리):

- 없는 아이콘이나 아이콘 팩. 아이콘 없이 그린다.
- 비어 있는 그룹, 중복된 연결선.

모든 문제를 한 번에 알려준다. 각 항목에는 위치, 고정된 코드, 원인, 고치는 방법이 있다.

```
order.specitect.yaml:5:5 error unknown-field nodes[0].name
  Unknown field "name".
  hint: Use "label" instead.
order.specitect.yaml:6:11 warning unknown-icon nodes[0].icon
  Icon "aws:lamda" does not exist, so it is drawn without an icon.
  hint: Did you mean "aws:lambda"?
order.specitect.yaml:12:9 error unknown-reference edges[0].to
  Node "orderdb" does not exist.
  hint: Did you mean "order-db"?
```

`--json`을 붙이면 같은 내용을 `{ ok, results: [{ file, ok, diagnostics: [{ severity, code, message, path, line, column, hint }] }] }` 형태로 받는다.

오류 코드: `syntax`, `invalid-type`, `missing-field`, `unknown-field`, `invalid-value`, `invalid-id`, `invalid-tag`, `invalid-icon`, `empty-list`, `empty-value`, `duplicate-id`, `unknown-reference`, `group-cycle`.
경고 코드: `unknown-icon`, `unknown-icon-pack`, `empty-group`, `duplicate-edge`, `invalid-theme-value`, `theme-font-size`.

## LLM 작성 가이드

`specitect guide`가 출력한다. 원본은 [guide.ts](../packages/specitect/src/guide.ts). 담긴 내용:

1. 작업 순서: 작성, `validate`, 오류 수정, `render`
2. 규칙: 원문에 없는 구성 요소를 지어내지 말 것, 좌표와 색을 쓰지 말 것
3. 필드 표와 허용 값
4. 아이콘 이름 찾는 방법과 현재 쓸 수 있는 팩
5. 완전한 예제와 자주 하는 실수
6. 모양을 바꾸는 방법

가이드의 예제가 유효한지, 모든 필드와 허용 값이 가이드에 있는지는 테스트가 확인한다.
