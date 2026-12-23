// 실제 키트에 꽂은 선 네 가닥입니다. board는 보드의 핀 순서(빵판 줄 번호와 같음), pin은 화면의 핀 순서입니다.
export const WIRES = [
  { id: 'VDD', name: '흰색', color: '#f1f1ee', board: 5, pin: 1, from: 'VMOD', to: 'VCC' },
  { id: 'SCK', name: '회색', color: '#85878c', board: 6, pin: 2, from: 'P0.27', to: 'SCL' },
  { id: 'SDA', name: '보라', color: '#7a3fc0', board: 7, pin: 3, from: 'P0.26', to: 'SDA' },
  { id: 'GND', name: '검정', color: '#1b1b1d', board: 8, pin: 0, from: 'GND', to: 'GND' },
];
