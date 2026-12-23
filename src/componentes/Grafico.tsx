// Gráfico da resposta: em cima a grandeza e o alvo, embaixo o esforço do atuador.
import { useEffect, useRef, useState } from 'react';
import type { Planta } from '../controle/plantas.ts';
import type { Foto } from '../useSimulacao.ts';
import type { Amostra } from '../controle/metricas.ts';
import { numero } from '../controle/metricas.ts';

const ESQ = 34;

type Props = { planta: Planta; foto: Foto; aoMudarAlvo: (v: number) => void };

export function Grafico({ planta, foto, aoMudarAlvo }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [largura, setLargura] = useState(600);
  const [mira, setMira] = useState<number | null>(null); // x do ponteiro
  const arrastando = useRef(false);
  const compacto = window.innerWidth <= 720; // tela estreita: gráfico baixo, para caber junto dos controles
  const ALTURA = compacto ? 214 : 320;
  const CIMA = { y: 10, h: compacto ? 122 : 208 };
  const BAIXO = { y: CIMA.y + CIMA.h + 28, h: compacto ? 34 : 50 };

  useEffect(() => {
    const obs = new ResizeObserver(([e]) => setLargura(Math.floor(e.contentRect.width)));
    obs.observe(caixa.current!);
    return () => obs.disconnect();
  }, []);

  const t0 = Math.max(foto.amostras[0]?.t ?? 0, foto.t - planta.janela);
  const x = (t: number) => ESQ + ((t - t0) / planta.janela) * (largura - ESQ - 6);
  const [min, max] = planta.faixa;
  const yv = (v: number) => CIMA.y + CIMA.h - ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * CIMA.h;
  const [umin, umax] = planta.saida;
  const yu = (u: number) => BAIXO.y + BAIXO.h - ((u - umin) / (umax - umin)) * BAIXO.h;

  useEffect(() => {
    const c = tela.current!;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(largura * dpr)) {
      c.width = Math.round(largura * dpr);
    }
    if (c.height !== Math.round(ALTURA * dpr)) c.height = Math.round(ALTURA * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, largura, ALTURA);
    const css = getComputedStyle(c);
    const cor = (n: string) => css.getPropertyValue(n).trim();
    g.font = `11px ${css.fontFamily}`;
    g.textBaseline = 'middle';

    g.strokeStyle = cor('--grade');
    g.fillStyle = cor('--suave');
    g.lineWidth = 1;
    g.textAlign = 'right';
    for (const v of planta.marcas) {
      g.beginPath();
      g.moveTo(ESQ, yv(v));
      g.lineTo(largura, yv(v));
      g.stroke();
      g.fillText(numero(v, 0), ESQ - 6, yv(v));
    }
    for (const u of [umin, umax]) {
      g.beginPath();
      g.moveTo(ESQ, yu(u));
      g.lineTo(largura, yu(u));
      g.stroke();
      g.fillText(String(u), ESQ - 6, yu(u));
    }

    g.save();
    g.beginPath();
    g.rect(ESQ, 0, largura - ESQ, ALTURA);
    g.clip();
    const linha = (dados: Amostra[], pegar: (a: Amostra) => number, estilo: string, largo: number, tracejado: number[] = []) => {
      g.beginPath();
      g.strokeStyle = estilo;
      g.lineWidth = largo;
      g.setLineDash(tracejado);
      g.lineJoin = 'round';
      dados.forEach((a, i) => (i ? g.lineTo(x(a.t), pegar(a)) : g.moveTo(x(a.t), pegar(a))));
      g.stroke();
    };
    linha(foto.sombra, (a) => yv(a.y), cor('--sombra'), 1.5);
    linha(foto.amostras, (a) => yv(a.alvo), cor('--alvo'), 1.5, [6, 5]);
    linha(foto.amostras, (a) => yv(a.y), cor('--medida'), 2.5);
    linha(foto.amostras, (a) => yu(a.u), cor('--esforco'), 1.5);
    g.setLineDash([]);
    g.restore();

    g.fillStyle = cor('--suave');
    g.textAlign = 'left';
    g.fillText(`${planta.atuador} (%)`, ESQ, BAIXO.y - 11);
    g.textAlign = 'right';
    g.fillText(`${numero(planta.janela, 0)} s de tempo simulado`, largura - 4, ALTURA - 8);
    if (mira !== null) {
      g.strokeStyle = cor('--suave');
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(mira, CIMA.y);
      g.lineTo(mira, BAIXO.y + BAIXO.h);
      g.stroke();
    }
  });

  const tMira = mira === null ? null : t0 + ((mira - ESQ) / (largura - ESQ - 6)) * planta.janela;
  const perto = tMira === null || tMira > foto.t ? null : foto.amostras.find((a) => a.t >= tMira);

  const ponteiro = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    setMira(px >= ESQ ? px : null);
    if (arrastando.current) {
      const v = min + ((CIMA.y + CIMA.h - py) / CIMA.h) * (max - min);
      const passo = planta.casas ? 0.1 : 1;
      aoMudarAlvo(Number((Math.round(Math.min(planta.alvos[1], Math.max(planta.alvos[0], v)) / passo) * passo).toFixed(planta.casas)));
    }
  };

  return (
    <div className="grafico" ref={caixa}>
      <ul className="legenda">
        <li className="l-medida">{planta.grandeza} ({planta.unidade})</li>
        <li className="l-alvo">Alvo</li>
        {foto.sombra.length > 1 && <li className="l-sombra">Tentativa anterior</li>}
      </ul>
      <canvas
        ref={tela}
        style={{ width: '100%', height: ALTURA }}
        role="img"
        aria-label={`Gráfico. ${planta.grandeza} agora: ${numero(foto.y, planta.casas)} ${planta.unidade}. Alvo: ${numero(foto.alvo, planta.casas)} ${planta.unidade}.`}
        onPointerDown={(e) => {
          arrastando.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          ponteiro(e);
        }}
        onPointerMove={ponteiro}
        onPointerUp={() => (arrastando.current = false)}
        onPointerCancel={() => (arrastando.current = false)}
        onPointerLeave={() => setMira(null)}
      />
      {perto && (
        <div className="dica-grafico" style={{ left: Math.min(mira!, largura - 130) }}>
          <b>{numero(perto.y, planta.casas + 1)} {planta.unidade}</b>
          <span>{planta.atuador.toLowerCase()} {numero(perto.u, 0)}%</span>
        </div>
      )}
    </div>
  );
}
