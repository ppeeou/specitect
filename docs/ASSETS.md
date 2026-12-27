# 에셋

명세에서는 `aws:rds`, `k8s:pod`처럼 `팩:이름`으로 참조한다. 짧은 별칭은 팩에서 관리한다.

패키지는 `packages/icons-aws`, `packages/icons-k8s`에 있다. 출처의 버전, 커밋, 해시는 각 패키지의 README에 적혀 있다.

## 사용할 출처 (2026-12-27 원문 확인)

| 팩 | 출처 | 라이선스 |
|---|---|---|
| `aws` | [awslabs/aws-icons-for-plantuml](https://github.com/awslabs/aws-icons-for-plantuml) v23.1의 `dist/aws-icons-mermaid.json` (SVG 871개) | 아이콘 CC-BY-ND 2.0, 코드 MIT |
| `k8s` | [kubernetes/community/icons](https://github.com/kubernetes/community/tree/master/icons) | Apache-2.0 또는 CC-BY-4.0 중 선택 |

## AWS 아이콘 배포 조건

CC-BY-ND 2.0은 출처를 표시하고 수정하지 않으면 재배포를 허용한다. 상업적 이용도 막지 않는다.

- 별도 패키지 `@specitect/icons-aws`에 담고 라이선스를 `CC-BY-ND-2.0`으로 표기한다. 코드 라이선스로 덮어쓰지 않는다.
- 라이선스 전문, 출처, 버전을 함께 넣는다.
- 원본을 수정하지 않는다. 색 변경, 모양 편집, 일부 잘라내기, SVGO 최적화를 하지 않는다. 비율을 유지한 크기 조절만 한다.
- 테마 CSS는 아이콘 바깥(노드 배경, 테두리, 글자)에만 적용한다. `<image>`로 넣으면 바깥 CSS가 안쪽에 닿지 않고 id 충돌도 피할 수 있다.
- AWS의 보증이나 제휴로 보이게 하지 않는다. README에 비공식 프로젝트임을 적는다. AWS 이름을 제품명에 쓰지 않는다.

### 피할 출처

- **aws.amazon.com에서 받은 압축 파일을 그대로 재배포:** 해당 페이지는 다이어그램 제작 용도만 허용한다고 적고 있고, [AWS IP License](https://aws.amazon.com/legal/aws-ip-license-terms)는 별도 라이선스가 없는 AWS Content의 배포와 수정을 금지한다.
- **npm `aws-icons`:** 제3자가 MIT로 표기했고 빌드에서 SVG를 최적화한다. AWS가 MIT를 허락했다는 근거를 확인하지 못했다.

### 남은 위험

- 저작권 라이선스와 상표권은 별개다. [AWS 상표 지침](https://aws.amazon.com/trademark-guidelines)은 서비스 로고도 AWS Marks에 포함한다.
- 원본을 data URI로 감싸는 것이 수정에 해당하지 않는다는 것은 우리 해석이다. 법률 검토를 받은 것은 아니다.

문제가 생기면 `icons-aws`만 내릴 수 있도록 코어가 이 패키지에 의존하지 않게 한다. 아이콘이 없으면 기본 도형으로 그린다.

## Kubernetes 아이콘

수정과 재배포가 가능하다. 라이선스와 출처를 표기한다. Kubernetes 로고는 The Linux Foundation의 등록 상표이므로 상표 지침을 따른다.

리소스와 인프라 구성 요소는 글자가 없는 `unlabeled`를 쓴다. 컨트롤 플레인 구성 요소 6개는 원본에 `labeled`만 있어서 그것을 쓴다.

## 다른 아이콘 팩

팩 형식은 Iconify JSON(`format: 'iconify'`) 또는 이름별 SVG 문서(`format: 'svg'`)다. `@iconify-json/*` 패키지의 JSON을 `createPack`에 넘기면 쓸 수 있다. 단색 Iconify 아이콘은 `currentColor`를 쓰는데, 이미지로 넣으면 검은색으로 나온다. 아직 해결하지 않았다.

## 회사 자체 아이콘

`--icons ./icons=acme`처럼 폴더와 접두사를 지정하면 `logo.svg`를 `acme:logo`로 쓸 수 있다. 라이브러리에서는 `specitect/node`의 `directoryPack`을 쓴다.

## 자체 아이콘 세트 (검토 중, 미구현)

사용자가 2026-12-27에 필요성을 언급했다. 추상화된 계층, 즉 "AWS RDS"가 아니라 "데이터베이스"처럼 벤더와 무관한 개념으로 그릴 때 쓸 아이콘이 지금은 없다. AWS 팩의 `generic-database` 같은 아이콘은 있지만 수정할 수 없다.

만든다면 고려할 점:

- **용도:** 논리 구조도용 개념 아이콘. 예: `generic:database`, `generic:queue`, `generic:service`, `generic:cache`, `generic:storage`, `generic:user`, `generic:gateway`, `generic:function`. 접두사와 목록은 정해지지 않았다.
- **라이선스:** 직접 그리면 MIT로 배포할 수 있어 수정이 자유롭다. 기존 세트를 쓴다면 수정과 재배포가 허용되는지 먼저 확인한다.
- **테마 연동:** 단색으로 그리고 `currentColor`를 쓰면 테마 색을 따르게 할 수 있다. 지금은 모든 아이콘을 `<image>`로 넣어서 CSS가 닿지 않으므로, 이 팩은 SVG를 그림 안에 직접 넣는 방식이 필요하다. 팩마다 삽입 방식을 고를 수 있게 하고, AWS 팩은 계속 `<image>`로 둔다. 직접 넣을 때는 스크립트와 이벤트 속성 제거, id 충돌 방지가 필요하다.
- **추상 계층과 구체 계층의 연결:** 같은 노드를 추상 그림에서는 `generic:database`로, 구체 그림에서는 `aws:rds`로 보여주려면 하나의 명세에서 여러 뷰를 만드는 기능과 함께 설계해야 한다. ROADMAP의 "여러 뷰" 항목과 묶어서 본다.

## 알려진 한계

- 어두운 테마에서 AWS의 검은 선 아이콘(`aws:user`, `aws:mobile-client` 등)이 잘 보이지 않는다. 원본에 `-dark` 변형(`aws:user-dark`)이 있지만 테마에 따라 자동으로 바꾸지는 않는다.
