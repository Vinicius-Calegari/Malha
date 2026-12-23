// O controlador PID e o laço de simulação.
import type { Ganhos, Planta, Estado } from './plantas.ts';

export const DT = 0.01; // o controlador roda a 100 Hz

export type Opcoes = { antiWindup: boolean; ruido: boolean };

export type Sim = {
  t: number;
  estado: Estado;
  alvo: number;
  integral: number; // parcela I, já em % de saída
  derivada: number; // velocidade da medida, filtrada
  anterior: number;
  u: number;
  empurrao: number; // segundos de perturbação que ainda faltam
  semente: number;
};

export function criarSim(planta: Planta, alvo = planta.alvo): Sim {
  return {
    t: 0,
    estado: { y: planta.inicio, v: 0, motor: 0, fila: [] },
    alvo,
    integral: 0,
    derivada: 0,
    anterior: planta.inicio,
    u: 0,
    empurrao: 0,
    semente: 1,
  };
}

// Sorteio repetível: a mesma simulação sempre dá o mesmo resultado.
function sortear(sim: Sim) {
  sim.semente = (sim.semente * 16807) % 2147483647;
  return sim.semente / 2147483647;
}

export function passoSim(sim: Sim, planta: Planta, g: Ganhos, opcoes: Opcoes) {
  const [min, max] = planta.saida;
  let medida = sim.estado.y;
  if (opcoes.ruido) {
    // Box-Muller: ruído com distribuição normal.
    medida += planta.ruido * Math.sqrt(-2 * Math.log(sortear(sim))) * Math.cos(2 * Math.PI * sortear(sim));
  }
  const erro = sim.alvo - medida;
  // Derivada sobre a medida (não sobre o erro): mudar o alvo não dá um tranco na saída.
  sim.derivada += ((medida - sim.anterior) / DT - sim.derivada) * (DT / (0.02 + DT));
  sim.anterior = medida;

  const semLimite = g.kp * erro + sim.integral - g.kd * sim.derivada;
  const saturando = (semLimite > max && erro > 0) || (semLimite < min && erro < 0);
  // Anti-windup: com o atuador no limite, acumular mais erro só atrasaria a volta.
  if (!(opcoes.antiWindup && saturando)) sim.integral += g.ki * erro * DT;
  sim.u = Math.min(max, Math.max(min, semLimite));

  planta.passo(sim.estado, sim.u, DT, sim.empurrao > 0);
  sim.empurrao = Math.max(0, sim.empurrao - DT);
  sim.t += DT;
}
