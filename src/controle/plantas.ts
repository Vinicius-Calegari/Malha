// Os quatro sistemas que o PID controla. Cada um é uma equação simples, resolvida passo a passo.

export type PlantaId = 'drone' | 'braco' | 'tanque' | 'forno';

export type Ganhos = { kp: number; ki: number; kd: number };

export type Estado = {
  y: number; // grandeza controlada
  v: number; // velocidade (só nos sistemas mecânicos)
  motor: number; // empuxo real do motor, que demora um pouco a responder
  fila: number[]; // saídas esperando o atraso de transporte
};

export type Planta = {
  id: PlantaId;
  nome: string;
  grandeza: string;
  unidade: string;
  casas: number;
  atuador: string;
  faixa: [number, number]; // eixo do gráfico
  marcas: number[]; // valores escritos no eixo
  alvos: [number, number]; // onde o alvo pode ficar
  alvo: number;
  inicio: number;
  saida: [number, number]; // limites do atuador, em %
  ganhos: Ganhos; // ponto de partida: funciona, mas dá para melhorar
  maximos: Ganhos;
  janela: number; // segundos mostrados no gráfico
  velocidade: number; // quantas vezes mais rápido que o relógio
  tolerancia: number; // erro aceito para considerar que chegou
  ruido: number; // desvio do ruído do sensor
  meta: { acomodacao: number; sobressinal: number };
  empurrao: { rotulo: string; duracao: number };
  atraso: number; // segundos entre o atuador mudar e o sistema sentir
  passo: (e: Estado, u: number, dt: number, empurrando: boolean) => void;
};

const limitar = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const RAD = Math.PI / 180;

export const PLANTAS: Planta[] = [
  {
    id: 'drone',
    nome: 'Drone',
    grandeza: 'Altura',
    unidade: 'm',
    casas: 1,
    atuador: 'Motores',
    faixa: [0, 10],
    marcas: [0, 2, 4, 6, 8, 10],
    alvos: [1, 8],
    alvo: 5,
    inicio: 0,
    saida: [0, 100],
    ganhos: { kp: 14, ki: 6, kd: 7 },
    maximos: { kp: 60, ki: 30, kd: 30 },
    janela: 12,
    velocidade: 1,
    tolerancia: 0.1,
    ruido: 0.02,
    meta: { acomodacao: 3.5, sobressinal: 8 },
    empurrao: { rotulo: 'Rajada de vento', duracao: 0.35 },
    atraso: 0,
    passo(e, u, dt, empurrando) {
      // 50% de motor segura o peso; o motor leva 0,15 s para responder.
      e.motor += (u - e.motor) * (dt / 0.15);
      let a = (e.motor / 50 - 1) * 9.81 - 0.4 * e.v;
      if (empurrando) a -= 14;
      e.v += a * dt;
      e.y += e.v * dt;
      if (e.y <= 0 && e.v < 0) {
        e.y = 0;
        e.v = 0;
      }
      if (e.y >= 12 && e.v > 0) {
        e.y = 12;
        e.v = 0;
      }
    },
  },
  {
    id: 'braco',
    nome: 'Braço',
    grandeza: 'Ângulo',
    unidade: '°',
    casas: 0,
    atuador: 'Motor',
    faixa: [-20, 180],
    marcas: [0, 45, 90, 135, 180],
    alvos: [0, 150],
    alvo: 90,
    inicio: 0,
    saida: [-100, 100],
    ganhos: { kp: 1.6, ki: 1.2, kd: 0.25 },
    maximos: { kp: 8, ki: 8, kd: 2 },
    janela: 8,
    velocidade: 1,
    tolerancia: 2,
    ruido: 0.4,
    meta: { acomodacao: 1.5, sobressinal: 5 },
    empurrao: { rotulo: 'Dar um tapa', duracao: 0.12 },
    atraso: 0,
    passo(e, u, dt, empurrando) {
      // A gravidade puxa mais quando o braço está na horizontal: o sistema não é linear.
      let a = 0.25 * u - 14.7 * Math.sin(e.y * RAD) - 1.5 * e.v * RAD;
      if (empurrando) a -= 55;
      e.v += (a / RAD) * dt;
      e.y += e.v * dt;
      if ((e.y <= -45 && e.v < 0) || (e.y >= 210 && e.v > 0)) e.v = 0;
      e.y = limitar(e.y, -45, 210);
    },
  },
  {
    id: 'tanque',
    nome: 'Tanque',
    grandeza: 'Nível',
    unidade: '%',
    casas: 0,
    atuador: 'Válvula',
    faixa: [0, 100],
    marcas: [0, 25, 50, 75, 100],
    alvos: [10, 85],
    alvo: 60,
    inicio: 10,
    saida: [0, 100],
    ganhos: { kp: 3, ki: 1.5, kd: 0 },
    maximos: { kp: 20, ki: 8, kd: 8 },
    janela: 24,
    velocidade: 2,
    tolerancia: 1,
    ruido: 0.25,
    meta: { acomodacao: 7, sobressinal: 3 },
    empurrao: { rotulo: 'Abrir o ralo', duracao: 2 },
    atraso: 0,
    passo(e, u, dt, empurrando) {
      // Entra água pela válvula e sai pelo fundo, mais rápido quanto mais cheio.
      let taxa = 0.18 * u - 1.6 * Math.sqrt(Math.max(e.y, 0));
      if (empurrando) taxa -= 9;
      e.y = limitar(e.y + taxa * dt, 0, 100);
    },
  },
  {
    id: 'forno',
    nome: 'Forno',
    grandeza: 'Temperatura',
    unidade: '°C',
    casas: 0,
    atuador: 'Resistência',
    faixa: [0, 260],
    marcas: [0, 50, 100, 150, 200, 250],
    alvos: [60, 220],
    alvo: 180,
    inicio: 25,
    saida: [0, 100],
    ganhos: { kp: 2, ki: 0.15, kd: 0 },
    maximos: { kp: 15, ki: 1.5, kd: 20 },
    janela: 80,
    velocidade: 5,
    tolerancia: 2,
    ruido: 0.5,
    meta: { acomodacao: 25, sobressinal: 5 },
    empurrao: { rotulo: 'Abrir a porta', duracao: 4 },
    atraso: 1.5,
    passo(e, u, dt, empurrando) {
      // O calor demora 1,5 s para chegar ao sensor: ganho alto demais faz oscilar.
      e.fila.push(u);
      const chegou = e.fila.length > Math.round(1.5 / dt) ? e.fila.shift()! : 0;
      let taxa = (2.5 * chegou - (e.y - 25)) / 12;
      if (empurrando) taxa -= 9;
      e.y += taxa * dt;
    },
  },
];

export const plantaPorId = (id: string) => PLANTAS.find((p) => p.id === id) ?? PLANTAS[0];
