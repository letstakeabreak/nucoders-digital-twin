// 산타의 선물 배달: NU40-DK V2 + 0.96인치 두 색 OLED (위 16줄 노랑, 아래 48줄 파랑)
// 버튼 1 선물 떨어뜨리기, 버튼 2 눈보라, 버튼 3 피날레, 버튼 4 루돌프 전속력
// 6초 동안 아무도 누르지 않으면 산타가 스스로 배달합니다.
#include <Adafruit_TinyUSB.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 oled(128, 64, &Wire, -1, 100000UL, 100000UL);

// 32x15
const uint8_t SLEIGH[] PROGMEM = {0x00, 0x00, 0x03, 0x00, 0x00, 0x00, 0x07, 0x80, 0x1C, 0x00, 0x0F, 0xC0, 0x3E, 0x00, 0x09, 0x80, 0x7F, 0x00, 0x06, 0xC0, 0x7F, 0x00, 0x0F, 0xE0, 0x7F, 0x80, 0x1F, 0xE8, 0x7F, 0xC0, 0x3F, 0xF7, 0xFF, 0xC0, 0x3F, 0xF8, 0x6F, 0xFF, 0xFF, 0xFC, 0x3F, 0xFF, 0xFF, 0xFC, 0x1F, 0xFF, 0xFF, 0xF8, 0x0F, 0xFF, 0xFF, 0xF0, 0x10, 0x80, 0x01, 0x08, 0x7F, 0xFF, 0xFF, 0xFE};
// 16x13
const uint8_t DEER_A[] PROGMEM = {0x00, 0x15, 0x00, 0x0E, 0x00, 0x0C, 0x00, 0x0F, 0x00, 0x1F, 0x80, 0x3C, 0x7F, 0xF8, 0x3F, 0xF8, 0x3F, 0xF0, 0x30, 0x60, 0x60, 0x30, 0xC0, 0x18, 0x80, 0x08};
// 16x13
const uint8_t DEER_B[] PROGMEM = {0x00, 0x15, 0x00, 0x0E, 0x00, 0x0C, 0x00, 0x0F, 0x00, 0x1F, 0x80, 0x3C, 0x7F, 0xF8, 0x3F, 0xF8, 0x3F, 0xF0, 0x18, 0xC0, 0x14, 0x60, 0x12, 0x20, 0x11, 0x20};
// 7x7
const uint8_t GIFT[] PROGMEM = {0x6C, 0x38, 0xFE, 0x92, 0xFE, 0x92, 0xFE};

const int GROUND = 55;
const int HOUSES = 3;
const int hx[HOUSES] = {4, 48, 92};      // 집 왼쪽
const int hw[HOUSES] = {30, 26, 32};     // 집 폭
const int hh[HOUSES] = {13, 19, 15};     // 벽 높이
const int cx[HOUSES] = {28, 53, 118};    // 굴뚝 가운데
const int cy[HOUSES] = {26, 20, 24};     // 굴뚝 꼭대기

const int FLAKES = 26;
float fx[FLAKES], fy[FLAKES], fv[FLAKES];
const int SPARKS = 24;
float px[SPARKS], py[SPARKS], vx[SPARKS], vy[SPARKS];

const float GRAVITY = 62.0;
float sx = -70, speed = 30;
bool giftOn = false;
float gx, gy, gvx, gvy;
int gifts = 0, sinceFinale = 0, autoHouse = 0;
unsigned long last = 0, pressedAt = 0, happyUntil = 0, stormUntil = 0, turboUntil = 0, finaleUntil = 0, burstAt = 0;
bool was[4] = {false, false, false, false};
volatile bool hit[4] = {false, false, false, false};
int leds = 0;

#ifdef NRF52840_XXAA
// 화면을 보내는 동안 눌러도 놓치지 않게 인터럽트로 받습니다 (실물 보드만)
void hit1() { hit[0] = true; }
void hit2() { hit[1] = true; }
void hit3() { hit[2] = true; }
void hit4() { hit[3] = true; }
#endif

void setLeds(int bits) {                 // V2 보드 LED는 LOW일 때 켜집니다
  leds = bits;
  digitalWrite(PIN_LED1, bits & 1 ? LOW : HIGH);
  digitalWrite(PIN_LED2, bits & 2 ? LOW : HIGH);
  digitalWrite(PIN_LED3, bits & 4 ? LOW : HIGH);
  digitalWrite(PIN_LED4, bits & 8 ? LOW : HIGH);
}

void dropGift() {
  if (giftOn || sx < -8 || sx > 122) return;
  giftOn = true;
  gx = sx + 8; gy = 10; gvx = speed; gvy = 0;
}

void startFinale(unsigned long now) {
  finaleUntil = now + 7000;
  sinceFinale = 0;
  burstAt = 0;
}

void act(int b, unsigned long now) {
  if (b == 0) { if (now < finaleUntil) finaleUntil = 0; else dropGift(); }
  if (b == 1) stormUntil = now + 5000;
  if (b == 2) startFinale(now);
  if (b == 3) turboUntil = now + 3000;
}

void readInput(unsigned long now) {
#ifndef NRF52840_XXAA
  const int pins[4] = {PIN_BUTTON1, PIN_BUTTON2, PIN_BUTTON3, PIN_BUTTON4};
  for (int i = 0; i < 4; i++) {
    bool down = digitalRead(pins[i]) == LOW;
    if (down && !was[i]) hit[i] = true;
    was[i] = down;
  }
#endif
  for (int i = 0; i < 4; i++) {
    if (!hit[i]) continue;
    hit[i] = false;
    if (now - pressedAt < 180) continue;  // 떨림 거르기
    pressedAt = now;
    act(i, now);
  }
  while (Serial.available()) {
    int c = Serial.read();
    if (c >= '1' && c <= '4') { pressedAt = now; act(c - '1', now); }
  }
}

void snow(float dt, unsigned long now) {
  bool storm = now < stormUntil;
  int n = storm ? FLAKES : 13;
  for (int i = 0; i < n; i++) {
    fy[i] += fv[i] * dt * (storm ? 2.6 : 1.0);
    fx[i] += (storm ? 70.0 : 5.0 * sin(now / 700.0 + i)) * dt;
    if (fy[i] > 63) { fy[i] = 16; fx[i] = random(128); }
    if (fx[i] > 127) fx[i] -= 128;
    if (fx[i] < 0) fx[i] += 128;
    if (i % 4 == 0) oled.fillRect((int)fx[i], (int)fy[i], 2, 2, SSD1306_WHITE);
    else oled.drawPixel((int)fx[i], (int)fy[i], SSD1306_WHITE);
  }
}

void stars(unsigned long now) {
  const int at[7] = {5, 23, 41, 63, 84, 103, 121};
  for (int i = 0; i < 7; i++) {
    if ((now / 400 + i * 3) % 5 == 0) continue;
    oled.drawPixel(at[i], (i * 5) % 13 + 1, SSD1306_WHITE);
  }
}

void town(unsigned long now) {
  for (int i = 0; i < HOUSES; i++) {
    int top = GROUND - hh[i], mid = hx[i] + hw[i] / 2, peak = top - 10;
    oled.fillRect(hx[i] - 2, peak, hw[i] + 4, GROUND - peak, SSD1306_BLACK);
    oled.fillRect(cx[i] - 4, cy[i], 9, top - cy[i], SSD1306_BLACK);
    oled.drawRect(cx[i] - 3, cy[i] + 2, 7, top - cy[i] - 2, SSD1306_WHITE);
    oled.fillRect(cx[i] - 4, cy[i], 9, 2, SSD1306_WHITE);
    oled.fillTriangle(hx[i] - 2, top, hx[i] + hw[i] + 1, top, mid, peak, SSD1306_WHITE);
    oled.fillTriangle(hx[i] + 3, top, hx[i] + hw[i] - 4, top, mid, peak + 3, SSD1306_BLACK);
    oled.drawRect(hx[i], top, hw[i], hh[i], SSD1306_WHITE);
    bool party = now < happyUntil;
    for (int k = 0; k < 2; k++) {
      int wx = hx[i] + 4 + k * (hw[i] - 13), wy = top + 3;
      bool lit = party ? (now / 120 + k + i) % 2 == 0 : (now / 1500 + i * 2 + k) % 4 != 0;
      if (lit) oled.fillRect(wx, wy, 5, 5, SSD1306_WHITE); else oled.drawRect(wx, wy, 5, 5, SSD1306_WHITE);
    }
    oled.fillRect(mid - 2, GROUND - 6, 4, 6, SSD1306_WHITE);
  }
  oled.fillRect(0, GROUND, 128, 9, SSD1306_WHITE);
  oled.setTextSize(1);
  oled.setTextColor(SSD1306_BLACK);
  oled.setCursor(3, GROUND + 1);
  oled.print("NUCODERS");
  oled.setCursor(gifts > 99 ? 74 : 80, GROUND + 1);
  oled.print("GIFT ");
  oled.print(gifts);
  oled.setTextColor(SSD1306_WHITE);
}

void sleigh(unsigned long now) {
  int x = (int)sx;
  bool step = (now / (now < turboUntil ? 90 : 200)) % 2 == 0;
  oled.drawBitmap(x, 0, SLEIGH, 32, 15, SSD1306_WHITE);
  for (int d = 0; d < 2; d++) {
    int dx = x + 35 + d * 18;
    bool up = d == 0 ? step : !step;
    if (up) oled.drawBitmap(dx, 1, DEER_A, 16, 13, SSD1306_WHITE); else oled.drawBitmap(dx, 2, DEER_B, 16, 13, SSD1306_WHITE);
  }
  if ((now / 250) % 2 == 0) oled.fillCircle(x + 70, 6, 1, SSD1306_WHITE);  // 루돌프 코
  if (now < turboUntil) for (int i = 0; i < 4; i++) oled.drawFastHLine(x - 6 - random(14), 2 + i * 4, 5 + random(8), SSD1306_WHITE);
}

void burst(int x, int y) {
  for (int i = 0; i < SPARKS; i++) {
    float a = random(628) / 100.0, v = random(8, 34);
    px[i] = x; py[i] = y; vx[i] = cos(a) * v; vy[i] = sin(a) * v;
  }
}

void sparks(float dt) {
  for (int i = 0; i < SPARKS; i++) {
    px[i] += vx[i] * dt; py[i] += vy[i] * dt; vy[i] += 22 * dt;
    if (py[i] >= 0 && py[i] < 64) oled.drawPixel((int)px[i], (int)py[i], SSD1306_WHITE);
  }
}

void finale(float dt, unsigned long now) {
  if (now - burstAt > 900) { burstAt = now; burst(random(12, 116), random(20, 44)); }
  sparks(dt);
  snow(dt, now);
  oled.fillRect(8, 21, 112, 18, SSD1306_BLACK);
  oled.setTextSize(2);
  oled.setCursor(34, 1);
  oled.print("MERRY");
  oled.setCursor(10, 23);
  oled.print("CHRISTMAS");
  oled.fillRect(22, 45, 84, 11, SSD1306_BLACK);
  oled.setTextSize(1);
  oled.setCursor(25, 47);
  oled.print(gifts);
  oled.print(gifts == 1 ? " GIFT SENT" : " GIFTS SENT");
  setLeds((now / 160) % 2 == 0 ? 5 : 10);
}

void deliver(float dt, unsigned long now) {
  float v = now < turboUntil ? 88 : 30;
  speed += (v - speed) * min(dt * 4, 1.0);
  sx += speed * dt;
  if (sx > 132) { sx = -74; autoHouse = 0; if (sinceFinale >= 4 && now - pressedAt > 6000) startFinale(now); }

  // 자동 배달: 지금 놓으면 굴뚝에 닿는 순간에 떨어뜨립니다
  if (now - pressedAt > 6000 && !giftOn && autoHouse < HOUSES) {
    float fall = sqrt(2.0 * (cy[autoHouse] - 15) / GRAVITY), aim = sx + 11.5 + speed * fall;
    if (aim >= cx[autoHouse]) { if (aim < cx[autoHouse] + 6) dropGift(); autoHouse++; }
  }

  stars(now);
  snow(dt, now);
  town(now);
  if (giftOn) {
    gvy += GRAVITY * dt; gx += gvx * dt; gy += gvy * dt;
    oled.drawBitmap((int)gx, (int)gy, GIFT, 7, 7, SSD1306_WHITE);
    for (int i = 0; i < HOUSES; i++) {
      if (gy + 7 < cy[i] || gy > cy[i] + 5 || abs(gx + 3.5 - cx[i]) > 6) continue;
      giftOn = false; gifts++; sinceFinale++; happyUntil = now + 1100;
      burst(cx[i], cy[i] - 2);
      Serial.print("HO HO HO "); Serial.println(gifts);
      break;
    }
    if (giftOn && (gy > GROUND - 7 || gx > 128)) { giftOn = false; burst((int)gx + 3, GROUND - 3); }
  }
  sparks(dt);
  sleigh(now);

  if (now < happyUntil) {
    oled.fillRoundRect(33, 17, 62, 11, 4, SSD1306_WHITE);
    oled.setTextSize(1);
    oled.setTextColor(SSD1306_BLACK);
    oled.setCursor(38, 19);
    oled.print("HO HO HO!");
    oled.setTextColor(SSD1306_WHITE);
    setLeds(1 << (now / 70) % 4);
  } else setLeds(1 << (now / 450) % 4);
}

#ifdef NRF52840_XXAA
// 실물 화면을 USB로 내보내 디지털 트윈이 똑같이 비춥니다
void mirror() {
  static char line[2056];
  const char* hex = "0123456789ABCDEF";
  if (!Serial) return;
  uint8_t* fb = oled.getBuffer();
  line[0] = 'F'; line[1] = 'B'; line[2] = hex[leds & 15];
  for (int i = 0; i < 1024; i++) { line[3 + i * 2] = hex[fb[i] >> 4]; line[4 + i * 2] = hex[fb[i] & 15]; }
  line[2051] = '\n';
  Serial.write((const uint8_t*)line, 2052);
}
#endif

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUTTON1, INPUT_PULLUP);
  pinMode(PIN_BUTTON2, INPUT_PULLUP);
  pinMode(PIN_BUTTON3, INPUT_PULLUP);
  pinMode(PIN_BUTTON4, INPUT_PULLUP);
  pinMode(PIN_LED1, OUTPUT);
  pinMode(PIN_LED2, OUTPUT);
  pinMode(PIN_LED3, OUTPUT);
  pinMode(PIN_LED4, OUTPUT);
#ifdef NRF52840_XXAA
  attachInterrupt(digitalPinToInterrupt(PIN_BUTTON1), hit1, FALLING);
  attachInterrupt(digitalPinToInterrupt(PIN_BUTTON2), hit2, FALLING);
  attachInterrupt(digitalPinToInterrupt(PIN_BUTTON3), hit3, FALLING);
  attachInterrupt(digitalPinToInterrupt(PIN_BUTTON4), hit4, FALLING);
#endif
  Wire.begin();
  Wire.setClock(100000);
  oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  oled.setTextWrap(false);
  oled.setTextColor(SSD1306_WHITE);
  for (int i = 0; i < FLAKES; i++) { fx[i] = random(128); fy[i] = random(16, 64); fv[i] = random(9, 20); }
  for (int i = 0; i < SPARKS; i++) py[i] = 99;
  last = millis();
  pressedAt = last - 6000;               // 켜자마자 산타가 스스로 배달을 시작합니다
}

void loop() {
  unsigned long now = millis();
  float dt = min((now - last) / 1000.0, 0.2);
  last = now;
  readInput(now);
  oled.clearDisplay();
  if (now < finaleUntil) finale(dt, now); else deliver(dt, now);
  oled.display();
#ifdef NRF52840_XXAA
  mirror();
#endif
}
