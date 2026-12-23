// O desenho de cada sistema.
import type { Planta } from '../controle/plantas.ts';
import type { Foto } from '../useSimulacao.ts';

const escala = (x: number, [a, b]: [number, number], de: number, ate: number) => de + ((x - a) / (b - a)) * (ate - de);

function Drone({ f }: { f: Foto }) {
  const altura = (m: number) => escala(m, [0, 10], 262, 30);
  const girando = f.motor > 4 ? 'girando' : '';
  return (
    <>
      {[0, 2, 4, 6, 8, 10].map((m) => (
        <g key={m}>
          <line className="marca" x1="30" x2="38" y1={altura(m)} y2={altura(m)} />
          <text className="rotulo" x="24" y={altura(m) + 4} textAnchor="end">{m}</text>
        </g>
      ))}
      <line className="chao" x1="30" x2="220" y1="276" y2="276" />
      <line className="alvo" x1="42" x2="216" y1={altura(f.alvo)} y2={altura(f.alvo)} />
      <g transform={`translate(130 ${altura(f.y)})`}>
        <path className="peca-linha" d="M-44 -2H44M-18 6l-8 10M18 6l8 10" />
        <rect className="peca" x="-20" y="-9" width="40" height="17" rx="8" />
        <path className="peca-linha" d="M-44 -2v-9M44 -2v-9" />
        <ellipse className={`helice ${girando}`} cx="-44" cy="-12" rx="22" ry="3" />
        <ellipse className={`helice ${girando}`} cx="44" cy="-12" rx="22" ry="3" />
      </g>
      {f.empurrando && <path className="vento" d="M70 40v36M110 28v44M150 36v40M190 46v30" />}
    </>
  );
}

function Braco({ f }: { f: Foto }) {
  const ponta = (graus: number, raio: number) => [120 + raio * Math.sin((graus * Math.PI) / 180), 150 + raio * Math.cos((graus * Math.PI) / 180)];
  const [x, y] = ponta(f.y, 98);
  const [ax, ay] = ponta(f.alvo, 112);
  return (
    <>
      <circle className="trilho" cx="120" cy="150" r="98" />
      <path className="suporte" d="M120 150v118M84 268h72" />
      <line className="alvo" x1="120" y1="150" x2={ax} y2={ay} />
      <line className="haste" x1="120" y1="150" x2={x} y2={y} />
      <circle className="peca" cx={x} cy={y} r="14" />
      <circle className="peca" cx="120" cy="150" r="18" />
      <circle className="furo" cx="120" cy="150" r="5" />
      {f.empurrando && <path className="vento" d="M196 92l-28 14M204 118l-30 6M190 70l-22 20" />}
    </>
  );
}

function Tanque({ f }: { f: Foto }) {
  const nivel = (p: number) => escala(p, [0, 100], 250, 50);
  return (
    <>
      <path className="cano" d="M24 22h66v14" />
      {f.u > 0.5 && <line className="jorro" x1="90" x2="90" y1="36" y2={nivel(f.y)} strokeWidth={1.5 + f.u / 12} />}
      <rect className="liquido" x="62" y={nivel(f.y)} width="116" height={250 - nivel(f.y)} />
      <path className="parede" d="M60 40v212h120V40" />
      <line className="alvo" x1="50" x2="194" y1={nivel(f.alvo)} y2={nivel(f.alvo)} />
      <path className="cano" d="M150 252v20h62" />
      {f.y > 0.5 && <line className="jorro" x1="214" x2="232" y1="272" y2="286" strokeWidth={f.empurrando ? 10 : 1 + Math.sqrt(f.y) / 3} />}
    </>
  );
}

function Forno({ f }: { f: Foto }) {
  const grau = (c: number) => escala(c, [0, 260], 244, 44);
  return (
    <>
      <rect className="parede" x="22" y="52" width="150" height="196" rx="14" />
      <rect className="vidro" x="38" y="70" width="118" height="132" rx="8" />
      <rect className="brasa" x="38" y="70" width="118" height="132" rx="8" opacity={Math.max(0, Math.min(1, (f.y - 25) / 220)) * 0.35} />
      <path className="resistencia" d="M46 224l10-9 10 18 10-18 10 18 10-18 10 18 10-18 10 18 10-18 10 9" opacity={0.18 + 0.82 * (f.u / 100)} />
      {f.empurrando && <path className="porta" d="M38 202l-26 34h118l26-34z" />}
      <rect className="termometro" x="194" y="40" width="14" height="210" rx="7" />
      <rect className="mercurio" x="197" y={grau(f.y)} width="8" height={Math.max(0, 248 - grau(f.y))} rx="4" />
      <line className="alvo" x1="186" x2="220" y1={grau(f.alvo)} y2={grau(f.alvo)} />
    </>
  );
}

const DESENHOS = { drone: Drone, braco: Braco, tanque: Tanque, forno: Forno };

export function Cena({ planta, foto }: { planta: Planta; foto: Foto }) {
  const Desenho = DESENHOS[planta.id];
  return (
    <svg className="cena" viewBox="0 0 240 300" role="img" aria-label={`Desenho: ${planta.nome}`}>
      <Desenho f={foto} />
    </svg>
  );
}
