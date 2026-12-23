// Faz a simulação andar junto com a tela e entrega uma "foto" a cada quadro.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Ganhos, Planta } from './controle/plantas.ts';
import { criarSim, passoSim, DT, type Opcoes, type Sim } from './controle/sim.ts';
import { medir, type Amostra, type Metricas } from './controle/metricas.ts';

type Rodada = {
  planta: Planta;
  sim: Sim;
  amostras: Amostra[];
  curva: Amostra[]; // o começo desta tentativa, que vira sombra na próxima
  sombra: Amostra[]; // curva da tentativa anterior
  inicio: { t: number; y: number };
  resultado: Metricas | null; // congelado quando estabiliza
  empurrada: boolean;
  passos: number;
};

export type Foto = {
  y: number;
  u: number;
  t: number;
  motor: number;
  empurrando: boolean;
  empurrada: boolean;
  alvo: number;
  amostras: Amostra[];
  sombra: Amostra[];
  metricas: Metricas;
};

function novaRodada(planta: Planta, alvo: number, sombra: Amostra[] = []): Rodada {
  const sim = criarSim(planta, alvo);
  const amostras = [{ t: 0, y: sim.estado.y, u: 0, alvo }];
  return { planta, sim, amostras, curva: amostras.slice(), sombra, inicio: { t: 0, y: sim.estado.y }, resultado: null, empurrada: false, passos: 0 };
}

function fotografar(r: Rodada): Foto {
  const desde = r.amostras.filter((a) => a.t >= r.inicio.t);
  const metricas = r.resultado ?? medir(desde, r.inicio, r.sim.alvo, r.planta);
  if (metricas.situacao === 'estavel') r.resultado = metricas;
  return {
    y: r.sim.estado.y,
    u: r.sim.u,
    t: r.sim.t,
    motor: r.sim.estado.motor,
    empurrando: r.sim.empurrao > 0,
    empurrada: r.empurrada,
    alvo: r.sim.alvo,
    amostras: r.amostras.slice(),
    sombra: r.sombra,
    metricas,
  };
}

export function useSimulacao(
  planta: Planta,
  alvo: number,
  ganhos: Ganhos,
  opcoes: Opcoes,
  pausado: boolean,
  aoEstabilizar: (m: Metricas, empurrada: boolean) => void,
) {
  const rodada = useRef<Rodada | null>(null);
  const entrada = useRef({ ganhos, opcoes, pausado, aoEstabilizar });
  const [foto, setFoto] = useState<Foto>(() => fotografar(novaRodada(planta, alvo)));

  useEffect(() => {
    entrada.current = { ganhos, opcoes, pausado, aoEstabilizar };
  }, [ganhos, opcoes, pausado, aoEstabilizar]);

  // Começa de novo do zero, guardando a curva anterior como sombra.
  const repetir = useCallback(() => {
    const antes = rodada.current;
    if (!antes) return;
    const sombra = antes.sim.t > 1 ? antes.curva : antes.sombra;
    rodada.current = novaRodada(antes.planta, antes.sim.alvo, sombra);
    setFoto(fotografar(rodada.current));
  }, []);

  const mudarAlvo = useCallback((novo: number) => {
    const r = rodada.current;
    if (!r || novo === r.sim.alvo) return;
    r.sim.alvo = novo;
    r.inicio = { t: r.sim.t, y: r.sim.estado.y };
    r.resultado = null;
    r.empurrada = false;
    r.sombra = [];
    setFoto(fotografar(r));
  }, []);

  const empurrar = useCallback(() => {
    const r = rodada.current;
    if (!r) return;
    r.sim.empurrao = r.planta.empurrao.duracao;
    r.inicio = { t: r.sim.t, y: r.sim.estado.y };
    r.resultado = null;
    r.empurrada = true;
    setFoto(fotografar(r));
  }, []);

  // Trocar de sistema recomeça sem sombra.
  useEffect(() => {
    rodada.current = novaRodada(planta, alvo);
    setFoto(fotografar(rodada.current));
    // O alvo novo é tratado por mudarAlvo, sem recomeçar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planta]);

  useEffect(() => {
    let quadro = 0;
    let antes = performance.now();
    let sobra = 0;
    const andar = (agora: number) => {
      quadro = requestAnimationFrame(andar);
      const passado = Math.min((agora - antes) / 1000, 0.1);
      antes = agora;
      const r = rodada.current;
      const { ganhos, opcoes, pausado, aoEstabilizar } = entrada.current;
      if (!r || pausado) return;
      sobra += passado * r.planta.velocidade;
      let andou = false;
      while (sobra >= DT) {
        passoSim(r.sim, r.planta, ganhos, opcoes);
        sobra -= DT;
        andou = true;
        if (++r.passos % 5 === 0) {
          const a = { t: r.sim.t, y: r.sim.estado.y, u: r.sim.u, alvo: r.sim.alvo };
          r.amostras.push(a);
          if (r.sim.t <= r.planta.janela) r.curva.push(a);
          if (r.sim.t - r.amostras[0].t > r.planta.janela * 2) r.amostras.shift();
        }
      }
      if (!andou) return;
      const jaTinha = r.resultado;
      setFoto(fotografar(r));
      if (!jaTinha && r.resultado) aoEstabilizar(r.resultado, r.empurrada);
    };
    quadro = requestAnimationFrame(andar);
    return () => cancelAnimationFrame(quadro);
  }, []);

  return { foto, repetir, mudarAlvo, empurrar };
}
