// Lê a resposta do sistema e diz, em português, o que aconteceu.
import type { Ganhos, Planta } from './plantas.ts';

export type Amostra = { t: number; y: number; u: number; alvo: number };

export type Metricas = {
  situacao: 'respondendo' | 'estavel' | 'oscilando' | 'parado';
  sobressinal: number; // % do degrau que passou do alvo
  acomodacao: number | null; // segundos até ficar dentro da tolerância
  erro: number; // alvo menos valor atual
  demorando: boolean; // já passou uma janela inteira sem estabilizar
};

export function medir(amostras: Amostra[], inicio: { t: number; y: number }, alvo: number, planta: Planta): Metricas {
  const degrau = alvo - inicio.y;
  const sentido = degrau >= 0 ? 1 : -1;
  const tolerancia = Math.max(Math.abs(degrau) * 0.02, planta.tolerancia);
  const espera = planta.janela * 0.15; // tempo parado no alvo antes de dar o veredito

  let pico = 0;
  let ultimaFora = inicio.t;
  for (const a of amostras) {
    pico = Math.max(pico, (a.y - alvo) * sentido);
    if (Math.abs(a.y - alvo) > tolerancia) ultimaFora = a.t;
  }
  const fim = amostras.at(-1) ?? { t: inicio.t, y: inicio.y };
  const erro = alvo - fim.y;
  const sobressinal = Math.abs(degrau) < tolerancia ? 0 : (pico / Math.abs(degrau)) * 100;
  const base = { sobressinal, erro, acomodacao: null, demorando: fim.t - inicio.t > planta.janela };

  if (fim.t - ultimaFora >= espera) {
    return { ...base, situacao: 'estavel', acomodacao: ultimaFora - inicio.t };
  }
  const decorrido = fim.t - inicio.t;
  if (decorrido < planta.janela * 0.6) return { ...base, situacao: 'respondendo' };

  // Compara o último terço da janela com o terço anterior.
  const terco = planta.janela / 3;
  const trecho = (de: number, ate: number) => amostras.filter((a) => a.t > fim.t - de && a.t <= fim.t - ate).map((a) => a.y);
  const amplitude = (v: number[]) => (v.length ? Math.max(...v) - Math.min(...v) : 0);
  const recente = amplitude(trecho(terco, 0));
  const antes = amplitude(trecho(terco * 2, terco));
  if (recente > tolerancia * 2 && recente > antes * 0.7) return { ...base, situacao: 'oscilando' };
  if (recente <= tolerancia && Math.abs(erro) > tolerancia) return { ...base, situacao: 'parado' };
  return { ...base, situacao: 'respondendo' };
}

export const numero = (x: number, casas = 1) => x.toFixed(casas).replace('.', ',');

export const comUnidade = (x: number, p: Planta, casas = p.casas) =>
  `${numero(x, casas)}${p.unidade === '°' ? '' : ' '}${p.unidade}`;

export const bateuMeta = (m: Metricas, planta: Planta) =>
  m.situacao === 'estavel' && m.acomodacao! <= planta.meta.acomodacao && m.sobressinal <= planta.meta.sobressinal;

export function veredito(m: Metricas, planta: Planta, g: Ganhos, empurrada = false): { frase: string; dica: string } {
  if (empurrada && m.situacao === 'estavel') {
    const frase =
      m.acomodacao! < 0.05 ? 'Aguentou o empurrão sem sair do alvo.' : `Voltou ao alvo em ${numero(m.acomodacao!)} s.`;
    return { frase, dica: 'Ganhos bons se recuperam rápido e sem balançar.' };
  }
  if (empurrada && m.situacao === 'respondendo' && !m.demorando) {
    return { frase: 'Voltando para o alvo…', dica: 'Veja quanto ele demora.' };
  }
  if (m.situacao === 'estavel') {
    const passou = m.sobressinal < 1 ? 'sem passar do alvo' : `passando ${Math.round(m.sobressinal)}% do alvo`;
    let dica = 'Dentro da meta.';
    if (m.sobressinal > planta.meta.sobressinal) dica = 'Para passar menos, aumente o Kd ou baixe o Kp.';
    else if (m.acomodacao! > planta.meta.acomodacao) dica = 'Para chegar mais rápido, mexa no Kp ou no Ki.';
    return { frase: `Chegou em ${numero(m.acomodacao!)} s, ${passou}.`, dica };
  }
  if (m.situacao === 'oscilando') {
    return { frase: 'Está balançando e não para.', dica: 'Baixe o Kp ou o Ki. Um pouco de Kd ajuda a frear.' };
  }
  if (m.situacao === 'parado') {
    const falta = comUnidade(Math.abs(m.erro), planta);
    return {
      frase: `Parou ${falta} ${m.erro > 0 ? 'abaixo' : 'acima'} do alvo.`,
      dica: g.ki === 0 ? 'Falta o Ki: é ele que corrige esse resto.' : 'O Ki está pequeno para corrigir o resto.',
    };
  }
  return m.demorando
    ? { frase: 'Ainda não estabilizou.', dica: 'Está lento ou nervoso demais. Mude um ganho e compare com a curva cinza.' }
    : { frase: 'Indo para o alvo…', dica: 'Acompanhe a curva.' };
}
