# 통합과학1 단원 평가 (피직쇼 이알백)

강의 영상을 본 뒤 푸는 확인 문제지입니다. 강의마다 10문항, 100점 만점이고 제출하면 바로 채점과 해설이 나옵니다.

- 사이트: https://pabre.github.io/physicshow-quiz/
- 강의별 주소: `https://pabre.github.io/physicshow-quiz/01/` ~ `/19/` (전체 목록은 `링크목록.md`)

## 고치는 방법

1. `src/qNN.json`(문항)이나 `src/units.json`(강의 목록, 영상 주소)을 고칩니다.
2. `python build.py` 를 실행하면 `NN/index.html`, `index.html`, `링크목록.md` 가 다시 만들어집니다.
3. 바뀐 파일을 커밋해서 `main` 에 올리면 사이트에 반영됩니다.

검사: `python build.py --check`
