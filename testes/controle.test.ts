import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLANTAS, plantaPorId } from '../src/controle/plantas.ts';
import { criarSim, passoSim } from '../src/controle/sim.ts';
import { medir, veredito, bateuMeta } from '../src/controle/metricas.ts';
import { simular, autoAjustar } from '../src/controle/autoajuste.ts';
import { sketch } from '../src/controle/arduino.ts';

const drone = plantaPorId('drone');

test('os ganhos iniciais estabilizam todos os sistemas sem passar da conta', () => {
  for (const p of PLANTAS) {
    const { metricas } = simular(p, p.ganhos);
    assert.equal(metricas.situacao, 'estavel', p.id);
    assert.ok(metricas.sobressinal < 10, p.id);
    assert.ok(!bateuMeta(metricas, p), `${p.id}: a meta não pode vir pronta`);
  }
});

test('o ajuste automático cumpre a meta dos quatro sistemas', () => {
  for (const p of PLANTAS) {
    const g = autoAjustar(p);
    assert.ok(bateuMeta(simular(p, g).metricas, p), `${p.id} ${JSON.stringify(g)}`);
    for (const k of ['kp', 'ki', 'kd'] as const) assert.ok(g[k] >= 0 && g[k] <= p.maximos[k]);
  }
});

test('sem integral o drone para abaixo do alvo, e o texto explica', () => {
  const g = { kp: 14, ki: 0, kd: 7 };
  const { metricas } = simular(drone, g);
  assert.equal(metricas.situacao, 'parado');
  assert.ok(metricas.erro > 1);
  assert.match(veredito(metricas, drone, g).dica, /Falta o Ki/);
});

test('ganho alto demais faz oscilar', () => {
  for (const p of [drone, plantaPorId('forno')]) {
    const { metricas } = simular(p, { kp: p.maximos.kp, ki: p.ganhos.ki, kd: 0 });
    assert.equal(metricas.situacao, 'oscilando', p.id);
  }
});

test('anti-windup reduz o sobressinal quando o atuador satura', () => {
  const p = plantaPorId('tanque');
  const pico = (antiWindup: boolean) => {
    const sim = criarSim(p);
    let max = 0;
    for (let i = 0; i < 4000; i++) {
      passoSim(sim, p, { kp: 3, ki: 4, kd: 0 }, { antiWindup, ruido: false });
      max = Math.max(max, sim.estado.y);
    }
    return max;
  };
  assert.ok(pico(false) > pico(true) + 5);
});

test('o atuador nunca passa dos limites, mesmo com ruído e empurrão', () => {
  for (const p of PLANTAS) {
    const sim = criarSim(p);
    for (let i = 0; i < 3000; i++) {
      if (i === 1500) sim.empurrao = p.empurrao.duracao;
      passoSim(sim, p, p.maximos, { antiWindup: true, ruido: true });
      assert.ok(sim.u >= p.saida[0] && sim.u <= p.saida[1]);
      assert.ok(Number.isFinite(sim.estado.y), p.id);
    }
  }
});

test('mudar o alvo não dá tranco na saída por causa da derivada', () => {
  const sim = criarSim(drone);
  const g = { kp: 0, ki: 0, kd: 20 };
  sim.alvo = 8;
  passoSim(sim, drone, g, { antiWindup: true, ruido: false });
  assert.equal(sim.u, 0);
});

test('a mesma simulação com ruído dá sempre o mesmo resultado', () => {
  const rodar = () => {
    const sim = criarSim(drone);
    for (let i = 0; i < 500; i++) passoSim(sim, drone, drone.ganhos, { antiWindup: true, ruido: true });
    return sim.estado.y;
  };
  assert.equal(rodar(), rodar());
});

test('sobressinal e tempo são medidos sobre o degrau', () => {
  const amostras = [];
  for (let t = 0; t <= 6; t += 0.05) {
    const y = t < 1 ? t * 6 : t < 2 ? 6 - (t - 1) : 5;
    amostras.push({ t, y, u: 0, alvo: 5 });
  }
  const m = medir(amostras, { t: 0, y: 0 }, 5, drone);
  assert.equal(m.situacao, 'estavel');
  assert.ok(Math.abs(m.sobressinal - 20) < 1);
  assert.ok(Math.abs(m.acomodacao! - 1.9) < 0.1);
});

test('o código para Arduino leva os ganhos e os limites', () => {
  const codigo = sketch(plantaPorId('braco'), { kp: 3.2, ki: 6.2, kd: 0.5 }, true);
  assert.match(codigo, /KP = 3\.2;/);
  assert.match(codigo, /SAIDA_MIN = -100;/);
  assert.match(codigo, /anti-windup/);
  assert.doesNotMatch(sketch(drone, drone.ganhos, false), /saturando/);
});
