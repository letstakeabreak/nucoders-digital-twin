# NU40-DK 디지털 트윈

NUcoders Christmas Vol.3 키트를 실제 치수로 옮긴 three.js(WebGL) 모형입니다. 1단위가 1mm입니다. Studio Display 화면의 Arduino IDE에서 쓴 코드를 가상 보드에서 실행합니다.

- 실행: `npm run dev`, 시험: `node --test tools/`
- `src/scene.js`: 카메라, 조명, 그리기 반복. 바뀐 것이 있을 때만 그립니다.
- `src/parts.js`: 부품 모델
- `src/twin.js`: 상태, 실제 보드 연결(Web Serial)
- `src/sketch/`: Arduino C++ 부분집합 컴파일러와 실행 환경. 구조체, 포인터, 참조, 블루투스는 지원하지 않습니다.
- `src/components/liquid-glass/`: bilalgursen/liquid-glass(MIT, eb79ea7) 원본입니다. 고치지 않습니다.

스케치 실행에 SharedArrayBuffer를 쓰므로 COOP, COEP 응답 머리글이 필요합니다(`vite.config.js`, `vercel.json`).
three는 0.180.0에 고정했습니다.

## 브랜치와 배포

작업은 `develop`에 올립니다. `main`에 머지하면 Vercel 배포본이 갱신됩니다. 다른 브랜치는 배포하지 않습니다(`vercel.json`의 `git.deploymentEnabled`).

## 실물과 맞춘 근거

- 핀 순서와 VMOD: 키트 회로도 3쪽과 6쪽, V2 공식 이미지
- LED는 핀이 LOW일 때 켜짐: 회로도 5쪽의 NC7WZ14 반전 버퍼, 실물 사진
- 화면 주소 0x3C: 실물 보드에서 I2C 검사
- 빵판 63줄, 전원 줄 색, 화면 모듈 모양, 흰색 USB 케이블: 실물 사진
- Studio Display와 Mac Studio: Apple 사양과 Apple 공식 3D 모델에서 잰 치수. 형상은 직접 만들었습니다.

## 자료 출처

- 보드 윗면 `public/nu40-top.jpg`: NUCODE 공식 문서의 NU-40 DK V2 이미지입니다. 재배포 허락은 받지 않았습니다. https://nucode.gitbook.io/nuseries/dks/nu-40-dk
- 조명 `studio.hdr`(photo_studio_01), 책상 `desk_*.jpg`(wood_table_001, 색 보정): Poly Haven, CC0
- 트리 그림: 키트의 `xmas_tree/trees_px.h`, 글꼴: Adafruit GFX Library
