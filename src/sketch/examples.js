const HEAD = `#include <Adafruit_TinyUSB.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 oled(128, 64, &Wire, -1, 100000UL, 100000UL);
`;
const START = `  Wire.begin();
  Wire.setClock(100000);
  oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  oled.setTextColor(SSD1306_WHITE);
`;
export const EXAMPLES = [
  { name: '글씨', code: `${HEAD}
void setup() {
  Serial.begin(115200);
${START}  oled.clearDisplay();
  oled.setTextSize(2);
  oled.setCursor(4, 16);
  oled.print("Hello");
  oled.setCursor(4, 38);
  oled.print("NU40");
  oled.display();
  Serial.println("Hello NU40");
}

void loop() {
}
` },
  { name: '버튼', code: `${HEAD}
int count = 0;
bool last = HIGH;

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUTTON1, INPUT_PULLUP);
  pinMode(PIN_LED1, OUTPUT);  // V2 보드 LED는 LOW일 때 켜져요
${START}}

void loop() {
  bool now = digitalRead(PIN_BUTTON1);
  if (last == HIGH && now == LOW) {
    count++;
    Serial.print("count ");
    Serial.println(count);
  }
  last = now;
  digitalWrite(PIN_LED1, now == LOW ? LOW : HIGH);

  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setCursor(0, 0);
  oled.print("BUTTON 1");
  oled.setTextSize(4);
  oled.setCursor(0, 24);
  oled.print(count);
  oled.display();
  delay(20);
}
` },
  { name: '눈', code: `${HEAD}
const int N = 24;
int x[N];
float y[N];
float speed[N];

void setup() {
${START}  for (int i = 0; i < N; i++) {
    x[i] = random(128);
    y[i] = random(64);
    speed[i] = random(5, 20) / 10.0;
  }
}

void loop() {
  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setCursor(20, 28);
  oled.print("MERRY CHRISTMAS");
  for (int i = 0; i < N; i++) {
    y[i] += speed[i];
    if (y[i] > 63) {
      y[i] = 0;
      x[i] = random(128);
    }
    oled.fillRect(x[i], (int)y[i], 2, 2, SSD1306_WHITE);
  }
  oled.display();
  delay(30);
}
` },
];
