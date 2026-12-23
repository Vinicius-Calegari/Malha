// Procura ganhos bons rodando a simulação muitas vezes, sem interface.
import type { Ganhos, Planta } from './plantas.ts';
import { criarSim, passoSim, DT } from './sim.ts';
import { medir, type Amostra, type Metricas } from './metricas.ts';

export function simular(planta: Planta, g: Ganhos, segundos = planta.janela) {
  const sim = criarSim(planta);
  const amostras: Amostra[] = [];
  let custo = 0;
  let uAnterior = 0;
  const passos = Math.round(segundos / DT);
  for (let i = 0; i < passos; i++) {
    passoSim(sim, planta, g, { antiWindup: true, ruido: false });
    const erro = Math.abs(sim.alvo - sim.estado.y) / Math.abs(planta.alvo - planta.inicio);
    custo += erro * (0.2 + sim.t / planta.janela) * DT; // erro que demora custa mais
    custo += (Math.abs(sim.u - uAnterior) / 100) * 0.002 * planta.janela; // atuador nervoso também custa
    uAnterior = sim.u;
    if (i % 5 === 4) amostras.push({ t: sim.t, y: sim.estado.y, u: sim.u, alvo: sim.alvo });
  }
  const metricas: Metricas = medir(amostras, { t: 0, y: planta.inicio }, planta.alvo, planta);
  return { amostras, metricas, custo: custo / planta.janela };
}

function nota(planta: Planta, g: Ganhos) {
  const { metricas, custo } = simular(planta, g);
  const excesso = Math.max(0, metricas.sobressinal - planta.meta.sobressinal * 0.6) / 100;
  const tempo = metricas.acomodacao ?? planta.janela * 2;
  return custo + excesso + (tempo / planta.janela) * 0.5;
}

// Busca por padrão: testa cada ganho para cima e para baixo e vai diminuindo o passo.
export function autoAjustar(planta: Planta): Ganhos {
  const chaves = ['kp', 'ki', 'kd'] as const;
  let melhor = { ...planta.ganhos };
  let menor = nota(planta, melhor);
  for (const inicio of [planta.ganhos, fracao(planta, 0.4, 0.2, 0.4), fracao(planta, 0.15, 0.08, 0.1)]) {
    let atual = { ...inicio };
    let valor = nota(planta, atual);
    for (let passo = 0.2; passo > 0.008; passo /= 2) {
      for (let mudou = true, voltas = 0; mudou && voltas < 6; voltas++) {
        mudou = false;
        for (const k of chaves) {
          for (const sinal of [1, -1]) {
            const x = Math.min(planta.maximos[k], Math.max(0, atual[k] + sinal * passo * planta.maximos[k]));
            const teste = { ...atual, [k]: x };
            const n = nota(planta, teste);
            if (n < valor - 1e-6) {
              atual = teste;
              valor = n;
              mudou = true;
              break;
            }
          }
        }
      }
    }
    if (valor < menor) {
      melhor = atual;
      menor = valor;
    }
  }
  const arredondar = (x: number) => Math.round(x * 100) / 100;
  return { kp: arredondar(melhor.kp), ki: arredondar(melhor.ki), kd: arredondar(melhor.kd) };
}

function fracao(p: Planta, a: number, b: number, c: number): Ganhos {
  return { kp: p.maximos.kp * a, ki: p.maximos.ki * b, kd: p.maximos.kd * c };
}
