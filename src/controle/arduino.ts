// Gera um sketch com os ganhos ajustados, para levar ao Arduino ou ESP32.
import type { Ganhos, Planta } from './plantas.ts';

export function sketch(planta: Planta, g: Ganhos, antiWindup: boolean) {
  const [min, max] = planta.saida;
  const integrar = antiWindup
    ? `  bool saturando = (saida > SAIDA_MAX && erro > 0) || (saida < SAIDA_MIN && erro < 0);
  if (!saturando) integral += KI * erro * dt;   // anti-windup`
    : `  integral += KI * erro * dt;`;
  return `// PID gerado pelo Malha (${planta.nome}: ${planta.grandeza.toLowerCase()} em ${planta.unidade}).
// Os ganhos valem para o modelo simulado. No sistema real, ajuste de novo,
// começando com valores menores.

const float KP = ${g.kp};
const float KI = ${g.ki};
const float KD = ${g.kd};
const float SAIDA_MIN = ${min};   // % do atuador
const float SAIDA_MAX = ${max};
const unsigned long PERIODO_US = 10000;   // 100 Hz

float alvo = ${planta.alvo};   // ${planta.unidade}
float integral = 0, derivada = 0, anterior = 0;
unsigned long ultimo = 0;

float lerSensor() {
  return 0;   // troque pela leitura do seu sensor, em ${planta.unidade}
}

void acionar(float porcento) {
  // troque pelo PWM do seu atuador
}

void setup() {
  anterior = lerSensor();
  ultimo = micros();
}

void loop() {
  if (micros() - ultimo < PERIODO_US) return;
  ultimo += PERIODO_US;
  const float dt = PERIODO_US / 1000000.0;

  float medida = lerSensor();
  float erro = alvo - medida;
  // Derivada da medida, com filtro, para o ruído não virar tranco.
  derivada += ((medida - anterior) / dt - derivada) * (dt / (0.02 + dt));
  anterior = medida;

  float saida = KP * erro + integral - KD * derivada;
${integrar}
  acionar(constrain(saida, SAIDA_MIN, SAIDA_MAX));
}
`;
}
