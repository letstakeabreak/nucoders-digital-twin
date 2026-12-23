# NU40-DK 디지털 트윈

[브라우저에서 실행하기](https://nucoders-digital-twin.vercel.app/) | [NUCODERS 작품 소개](https://nu-coders.com/#/p/u-e79e87e6-6986-44cb-acea-8ad4c35541db) | [로컬 실행](#로컬-실행)

실물 보드 없이 산타 게임을 하고, 배선을 바꾸고, Arduino 코드를 실행해 볼 수 있습니다. NUcoders Christmas Vol.3 키트를 Three.js로 재현했습니다. 3D 공간의 한 단위는 실제 1mm입니다.

![NU40-DK와 OLED가 연결된 빵판, 가상 Arduino IDE, 왼쪽 배선 조작 패널](docs/digital-twin.png)

## 첫 선물 배달하기

1. 왼쪽에서 **산타**를 선택하고 아래쪽의 **화면**을 누릅니다. OLED가 크게 보입니다.
2. 산타가 집 위를 지날 때 **보드 버튼 1**을 눌러 선물을 떨어뜨립니다. 키보드 숫자 1로도 조작할 수 있습니다.
3. **배선**을 선택하고 왼쪽의 흰색 전원선(VMOD, VCC)을 껐다가 켜 보세요. OLED가 배선에 어떻게 반응하는지 볼 수 있습니다.

| 해 보고 싶은 일 | 조작 방법 |
| --- | --- |
| 부품을 가까이서 보기 | **보드**를 선택한 뒤 드래그로 돌리고 휠로 확대합니다. |
| 다른 예제 실행하기 | **트리**나 **글씨**를 선택합니다. |
| 직접 코드 쓰기 | **내 코드**를 선택하고 **맥**을 눌러 가상 Arduino IDE를 엽니다. 코드를 수정한 뒤 가상 보드에 업로드합니다. |

가상 보드는 Arduino C++ 문법의 일부를 실행합니다. 구조체, 포인터, 참조, 블루투스는 지원하지 않습니다.

## 실물 보드 화면 비추기

화면 전송 기능이 있는 [산타 스케치](src/sketch/santa.ino)를 실행 중인 NU40-DK를 USB로 연결합니다. Chrome이나 Edge에서 **실제 보드 연결**을 누르고 보드의 시리얼 포트를 선택합니다. 포트가 열리지 않으면 Arduino 시리얼 모니터를 닫고 다시 연결하세요.

연결 중에는 실물 OLED 화면이 가상 보드에 표시되고 가상 버튼 입력은 실물로 전송됩니다. 연결 버튼은 펌웨어를 설치하지 않습니다.

## 로컬 실행

Node.js 22.12 이상과 npm을 준비합니다. 프로젝트를 내려받을 폴더에서 다음 명령을 실행합니다.

```sh
git clone https://github.com/letstakeabreak/nucoders-digital-twin.git
cd nucoders-digital-twin
npm ci
npm run dev
```

터미널에 표시된 로컬 주소를 엽니다. 기본 주소는 [localhost:5173](http://localhost:5173)입니다.

```sh
node --test tools/
npm run build
npm run preview
```

위 명령은 차례로 스케치를 테스트하고, 배포 파일을 만들고, 빌드 결과를 로컬에서 엽니다. 스케치 실행에는 `SharedArrayBuffer`가 필요합니다. 다른 서버에 배포한다면 [Vite 설정](vite.config.js)과 [Vercel 설정](vercel.json)의 COOP 및 COEP 응답 헤더를 유지하세요.

## 코드 구성

- `src/scene.js`: 카메라, 조명, 그리기 반복. 바뀐 것이 있을 때만 그립니다.
- `src/parts.js`: 부품 모델
- `src/twin.js`: 상태, 실제 보드 연결(Web Serial)
- `src/sketch/`: Arduino C++ 부분집합 컴파일러와 실행 환경. 구조체, 포인터, 참조, 블루투스는 지원하지 않습니다.
- `src/sketch/santa.ino`: 실물 보드와 가상 보드에서 함께 도는 산타 스케치. 실물은 화면을 USB로 내보내고 트윈이 그대로 비춥니다.
- `tools/preview.mjs`: 스케치 화면을 그림으로 뽑아 봅니다.
- `src/components/liquid-glass/`: bilalgursen/liquid-glass(MIT, eb79ea7) 원본입니다. 고치지 않습니다.

## 브랜치와 배포

작업은 `develop`에 올립니다. `main`에 머지하면 Vercel 배포본이 갱신됩니다. 다른 브랜치는 배포하지 않습니다(`vercel.json`의 `git.deploymentEnabled`).

## 실물과 맞춘 근거

- 핀 순서와 VMOD: 키트 회로도 3쪽과 6쪽, V2 공식 이미지
- LED는 핀이 LOW일 때 켜짐: 회로도 5쪽의 NC7WZ14 반전 버퍼, 실물 사진
- 화면 주소 0x3C: 실물 보드에서 I2C 검사
- 빵판 63줄, 전원 줄 색, 화면 모듈 모양, 흰색 USB 케이블: 실물 사진
- 화면은 두 색 고정(위 16줄 노랑, 아래 48줄 파랑): 실물 사진
- Studio Display와 Mac Studio: Apple 사양과 Apple 공식 3D 모델에서 잰 치수. 형상은 직접 만들었습니다.

## Apple 자료

`tools/apple-local.sh`를 실행하면 Apple 공식 3D 모델(USDZ), 이 맥의 앱 아이콘, SF Symbols, 배경화면을 `local/`에 준비합니다. localhost에서만 쓰이고 Git과 배포본에는 들어가지 않습니다. 공개본은 직접 만든 모델과 그림을 씁니다. 근거는 아래와 같습니다(2026-12-23 확인).

- 3D 모델: Apple 웹사이트 이용 약관은 서면 동의 없이 콘텐츠를 다른 웹사이트에 복제하거나 게시하는 것을 금지합니다. https://www.apple.com/legal/internet-services/terms/site.html
- Figma UI 키트: Apple Design Resources License 2.B는 "You may not embed the Apple Design Resources in any software programs or other products"라고 정합니다. 용도는 Apple 플랫폼용 앱의 시안 제작으로 한정됩니다.
- 로고와 아이콘: Apple 상표 지침은 서면 허가 없이 Apple 로고와 Apple 소유 아이콘을 웹사이트에 쓰는 것을 금지합니다. https://www.apple.com/legal/intellectual-property/guidelinesfor3rdparties.html
- iOS 앱: App Store 심사 지침 5.2.5는 기존 Apple 제품이나 인터페이스와 혼동될 만큼 비슷한 앱을 금지합니다. https://developer.apple.com/app-store/review/guidelines/

## 자료 출처

- 보드 윗면 `public/nu40-top.jpg`: NUCODE 공식 문서의 NU-40 DK V2 이미지입니다. 재배포 허락은 받지 않았습니다. https://nucode.gitbook.io/nuseries/dks/nu-40-dk
- 조명 `studio.hdr`(photo_studio_01), 책상 `desk_*.jpg`(wood_table_001, 색 보정): Poly Haven, CC0
- 트리 그림: 키트의 `xmas_tree/trees_px.h`, 글꼴: Adafruit GFX Library
