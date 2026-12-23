# Malha

Bancada de controle PID no navegador. Mexa nos ganhos e veja um drone, um braço robótico, um tanque e um forno reagirem em tempo real.

**Abrir:** https://vinicius-calegari.github.io/Malha/

![Gráfico comparando uma tentativa que oscila com um ajuste que chega sem balançar](public/og.jpg)

## O que dá para fazer

- Ajustar **Kp**, **Ki** e **Kd** e comparar a curva nova com a anterior, que fica em cinza
- Ler o resultado em uma frase: quanto demorou, quanto passou do alvo, se está oscilando ou se parou antes
- Empurrar o sistema (vento, tapa, ralo aberto, porta aberta) e ver como se recupera
- Ligar ruído no sensor e desligar o anti-windup para ver o que cada um causa
- Cumprir a meta de cada sistema, ou pedir o ajuste automático
- Copiar um link com o seu ajuste
- Gerar um sketch em C++ para Arduino ou ESP32 com os ganhos encontrados

## Os quatro sistemas

| Sistema | O que ele ensina |
| --- | --- |
| Drone | Sem integral, a gravidade deixa o drone abaixo do alvo |
| Braço | A gravidade muda com o ângulo: o sistema não é linear |
| Tanque | A válvula satura, e o anti-windup faz diferença |
| Forno | O calor demora a chegar ao sensor: ganho alto faz oscilar |

## Como está organizado

| Arquivo | O que faz |
| --- | --- |
| `src/controle/plantas.ts` | As equações dos quatro sistemas |
| `src/controle/sim.ts` | O PID (100 Hz, derivada sobre a medida com filtro, anti-windup) |
| `src/controle/metricas.ts` | Mede a resposta e escreve o resultado |
| `src/controle/autoajuste.ts` | Busca ganhos rodando a simulação várias vezes |
| `src/useSimulacao.ts` | Liga a simulação à tela |
| `src/componentes/` | Desenhos em SVG e gráfico em canvas |

## Rodando

```bash
npm install
npm test
npm run dev
```

## Limites

- Os modelos são simplificados. Os ganhos encontrados aqui são um ponto de partida: em um sistema real é preciso ajustar de novo.
- O sketch gerado precisa da leitura do seu sensor e do acionamento do seu atuador.

React, TypeScript, Vite e GSAP. Feito com ajuda do Claude Code.
