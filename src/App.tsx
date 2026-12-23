import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { PLANTAS, plantaPorId, type Ganhos, type PlantaId } from './controle/plantas.ts';
import { bateuMeta, comUnidade, numero, veredito, type Metricas } from './controle/metricas.ts';
import { autoAjustar } from './controle/autoajuste.ts';
import { sketch } from './controle/arduino.ts';
import { useSimulacao } from './useSimulacao.ts';
import { Cena } from './componentes/Cena.tsx';
import { Grafico } from './componentes/Grafico.tsx';
import './App.css';

gsap.registerPlugin(useGSAP);

const CONTROLES = [
  { chave: 'kp', nome: 'Força', sigla: 'Kp', texto: 'Empurra mais forte quanto mais longe está do alvo.' },
  { chave: 'ki', nome: 'Memória', sigla: 'Ki', texto: 'Soma o erro que sobrou, até ele sumir.' },
  { chave: 'kd', nome: 'Freio', sigla: 'Kd', texto: 'Segura quando a aproximação está rápida demais.' },
] as const;

const GUARDADO = 'malha-metas';
const porPlanta = <T,>(f: (p: (typeof PLANTAS)[number]) => T) =>
  Object.fromEntries(PLANTAS.map((p) => [p.id, f(p)])) as Record<PlantaId, T>;

// Endereço no formato #drone/17.25-7.88-10.5, para compartilhar um ajuste.
function doEndereco() {
  const [id, valores] = location.hash.slice(1).split('/');
  const planta = plantaPorId(id);
  const [kp, ki, kd] = (valores ?? '').split('-').map(Number);
  const valido = [kp, ki, kd].every((v) => Number.isFinite(v) && v >= 0);
  const ganhos = porPlanta((p) => p.ganhos);
  if (valores && valido && planta.id === id) {
    const m = planta.maximos;
    ganhos[planta.id] = { kp: Math.min(kp, m.kp), ki: Math.min(ki, m.ki), kd: Math.min(kd, m.kd) };
  }
  return { id: planta.id, ganhos };
}

function lerMetas(): PlantaId[] {
  try {
    const lista = JSON.parse(localStorage.getItem(GUARDADO) ?? '[]');
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [inicial] = useState(doEndereco);
  const [id, setId] = useState<PlantaId>(inicial.id);
  const [ganhos, setGanhos] = useState(inicial.ganhos);
  const [alvos, setAlvos] = useState(() => porPlanta((p) => p.alvo));
  const [ruido, setRuido] = useState(false);
  const [antiWindup, setAntiWindup] = useState(true);
  const [pausado, setPausado] = useState(false);
  const [automatico, setAutomatico] = useState(() => porPlanta(() => false));
  const [ajustando, setAjustando] = useState(false);
  const [metas, setMetas] = useState(lerMetas);
  const [aviso, setAviso] = useState('');

  const planta = plantaPorId(id);
  const g = ganhos[id];
  const raiz = useRef<HTMLDivElement>(null);
  const espera = useRef(0);
  const ajuda = useRef<HTMLDialogElement>(null);
  const codigo = useRef<HTMLDialogElement>(null);

  const aoEstabilizar = useCallback(
    (m: Metricas, empurrada: boolean) => {
      if (empurrada || ruido || automatico[id] || !bateuMeta(m, planta)) return;
      setMetas((antes) => {
        if (antes.includes(id)) return antes;
        const novas = [...antes, id];
        localStorage.setItem(GUARDADO, JSON.stringify(novas));
        return novas;
      });
    },
    [id, planta, ruido, automatico],
  );

  const { foto, repetir, mudarAlvo, empurrar } = useSimulacao(
    planta,
    alvos[id],
    g,
    { antiWindup, ruido },
    pausado,
    aoEstabilizar,
  );

  // Depois de mexer em algo, o teste recomeça sozinho e a curva antiga fica de comparação.
  const recomecar = () => {
    clearTimeout(espera.current);
    espera.current = window.setTimeout(repetir, 450);
    setPausado(false);
  };

  const trocar = (novo: PlantaId) => {
    clearTimeout(espera.current);
    setId(novo);
    setPausado(false);
  };

  const definirAlvo = (v: number) => {
    setAlvos((a) => ({ ...a, [id]: v }));
    mudarAlvo(v);
  };

  const definirGanhos = (novos: Ganhos, veioDoAuto = false) => {
    setGanhos((todos) => ({ ...todos, [id]: novos }));
    setAutomatico((a) => ({ ...a, [id]: veioDoAuto }));
    recomecar();
  };

  const ajustarSozinho = () => {
    setAjustando(true);
    // Deixa o botão mudar na tela antes de começar a conta.
    setTimeout(() => {
      definirGanhos(autoAjustar(planta), true);
      setAjustando(false);
    }, 30);
  };

  const copiar = (texto: string, ok: string) => {
    navigator.clipboard.writeText(texto).then(
      () => setAviso(ok),
      () => setAviso('Não deu para copiar. Selecione e copie à mão.'),
    );
    setTimeout(() => setAviso(''), 2500);
  };

  useEffect(() => {
    history.replaceState(null, '', `#${id}/${g.kp}-${g.ki}-${g.kd}`);
  }, [id, g]);

  const { frase, dica } = veredito(foto.metricas, planta, g, foto.empurrada);
  const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  useGSAP(
    () => {
      if (!semMovimento()) gsap.fromTo('.palco', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' });
    },
    { dependencies: [id], scope: raiz },
  );
  useGSAP(
    () => {
      if (!semMovimento()) gsap.fromTo('.veredito', { opacity: 0.2, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' });
    },
    { dependencies: [frase], scope: raiz },
  );

  const passoAlvo = planta.casas ? 0.1 : 1;
  const conquistou = metas.includes(id);

  return (
    <div className="pagina" ref={raiz}>
      <header>
        <h1>Malha</h1>
        <button className="link" onClick={() => ajuda.current?.showModal()}>
          Como funciona
        </button>
      </header>

      <main>
        <nav className="seletor" aria-label="Sistema">
          {PLANTAS.map((p) => (
            <button key={p.id} aria-pressed={p.id === id} onClick={() => trocar(p.id)}>
              {p.nome}
              {metas.includes(p.id) && <span aria-label=", meta cumprida"> ✓</span>}
            </button>
          ))}
        </nav>

        <div className="veredito" aria-live="polite">
          <h2>{frase}</h2>
          <p>{dica}</p>
        </div>

        <section className="palco">
          <p className="veredito-curto" aria-hidden="true">
            {frase}
          </p>
          <div className="desenho">
            <Cena planta={planta} foto={foto} />
            <output>
              {numero(foto.y, planta.casas)}
              <small> {planta.unidade}</small>
            </output>
          </div>
          <Grafico planta={planta} foto={foto} aoMudarAlvo={definirAlvo} />
        </section>

        <div className="transporte">
          <button onClick={repetir}>Repetir teste</button>
          <button onClick={empurrar}>{planta.empurrao.rotulo}</button>
          <button onClick={() => setPausado((p) => !p)}>{pausado ? 'Continuar' : 'Pausar'}</button>
          <label className="alvo-campo">
            Alvo
            <input
              type="range"
              min={planta.alvos[0]}
              max={planta.alvos[1]}
              step={passoAlvo}
              value={alvos[id]}
              onChange={(e) => definirAlvo(Number(e.target.value))}
            />
            <span>
              {comUnidade(alvos[id], planta)}
            </span>
          </label>
        </div>

        <section className="ganhos" aria-label="Ganhos do controlador">
          {CONTROLES.map((c) => (
            <div key={c.chave} className="ganho">
              <label htmlFor={c.chave}>
                {c.nome} <small>{c.sigla}</small>
              </label>
              <output htmlFor={c.chave}>{numero(g[c.chave], 2)}</output>
              <input
                id={c.chave}
                type="range"
                min={0}
                max={planta.maximos[c.chave]}
                step={planta.maximos[c.chave] / 400}
                value={g[c.chave]}
                onChange={(e) => definirGanhos({ ...g, [c.chave]: Math.round(Number(e.target.value) * 100) / 100 })}
              />
              <p>{c.texto}</p>
            </div>
          ))}
        </section>

        <p className={conquistou ? 'meta cumprida' : 'meta'}>
          {conquistou ? 'Meta cumprida: ' : 'Sua meta: '}
          estabilizar em até {numero(planta.meta.acomodacao)} s passando no máximo {planta.meta.sobressinal}% do alvo.
        </p>

        <div className="acoes">
          <button className="principal" onClick={() => codigo.current?.showModal()}>
            Levar para o Arduino
          </button>
          <button onClick={ajustarSozinho} disabled={ajustando}>
            {ajustando ? 'Ajustando…' : 'Ajustar sozinho'}
          </button>
          <button onClick={() => definirGanhos(planta.ganhos)}>Voltar ao começo</button>
          <button onClick={() => copiar(location.href, 'Link copiado.')}>Copiar link do ajuste</button>
        </div>

        <div className="opcoes">
          <label>
            <input type="checkbox" checked={ruido} onChange={(e) => (setRuido(e.target.checked), recomecar())} />
            Ruído no sensor
          </label>
          <label>
            <input type="checkbox" checked={antiWindup} onChange={(e) => (setAntiWindup(e.target.checked), recomecar())} />
            Anti-windup
          </label>
        </div>
        <p className="aviso" role="status">
          {aviso}
        </p>
      </main>

      <footer>
        Projeto de Vinícius Calegari ·{' '}
        <a href="https://github.com/Vinicius-Calegari/Malha" target="_blank" rel="noopener">
          Código
        </a>
      </footer>

      <dialog ref={ajuda} aria-labelledby="t-ajuda">
        <h2 id="t-ajuda">Como funciona</h2>
        <p>
          Um controlador PID compara onde o sistema está com onde deveria estar e decide quanto acionar o motor, a válvula
          ou a resistência, 100 vezes por segundo.
        </p>
        <dl>
          <dt>Força (proporcional)</dt>
          <dd>Age na hora, na medida do erro. Sozinha, costuma parar antes do alvo ou balançar.</dd>
          <dt>Memória (integral)</dt>
          <dd>Acumula o erro. É ela que vence a gravidade ou o vazamento e zera a diferença.</dd>
          <dt>Freio (derivativo)</dt>
          <dd>Olha a velocidade. Reduz o balanço, mas amplifica o ruído do sensor.</dd>
          <dt>Anti-windup</dt>
          <dd>Para de acumular memória quando o atuador já está no máximo.</dd>
        </dl>
        <p>Toque ou arraste no gráfico para mudar o alvo. Os modelos são simplificados, para estudar o comportamento.</p>
        <form method="dialog">
          <button className="principal">Entendi</button>
        </form>
      </dialog>

      <dialog ref={codigo} aria-labelledby="t-codigo" className="largo">
        <h2 id="t-codigo">Seu ajuste em C++</h2>
        <pre tabIndex={0}>{sketch(planta, g, antiWindup)}</pre>
        <form method="dialog">
          <button type="button" className="principal" onClick={() => copiar(sketch(planta, g, antiWindup), 'Código copiado.')}>
            Copiar código
          </button>
          <button>Fechar</button>
          <span role="status">{aviso}</span>
        </form>
      </dialog>
    </div>
  );
}
