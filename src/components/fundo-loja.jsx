import { memo } from "react"
import { useFesta } from "@/lib/festas"

/**
 * Fundo animado da loja: celulares e acessórios em traço fino flutuando (sempre).
 * Natal (1 a 25/12): neve caindo + alguns desenhos viram presente, estrela e pinheiro.
 * Ano Novo (26/12 a 7/1): fogos de artifício, confete dourado + taças, estrelas e relógio.
 * Fica ATRÁS das telas de vidro (z-index -1 dentro do #root). Some para quem pede menos movimento.
 */

const DESENHOS = {
  celular: (
    <>
      <rect x="18" y="4" width="28" height="56" rx="6" />
      <path d="M28 9h8" />
      <circle cx="32" cy="53" r="2" />
    </>
  ),
  celularDeitado: (
    <>
      <rect x="4" y="18" width="56" height="28" rx="6" />
      <path d="M9 28v8" />
      <rect x="15" y="23" width="38" height="18" rx="2" opacity=".5" />
    </>
  ),
  fone: (
    <>
      <path d="M12 38v-6a20 20 0 0 1 40 0v6" />
      <rect x="8" y="36" width="10" height="18" rx="4" />
      <rect x="46" y="36" width="10" height="18" rx="4" />
    </>
  ),
  carregador: (
    <>
      <rect x="20" y="8" width="24" height="26" rx="5" />
      <path d="M27 8V2M37 8V2" />
      <path d="M32 34v8c0 8-10 8-10 16" />
      <path d="M34 18l-4 6h5l-4 6" />
    </>
  ),
  relogio: (
    <>
      <rect x="18" y="16" width="28" height="32" rx="8" />
      <path d="M24 16l2-12h12l2 12M24 48l2 12h12l2-12" />
      <path d="M32 26v7l5 3" />
    </>
  ),
  chip: (
    <>
      <path d="M16 6h24l10 10v42H16z" />
      <rect x="23" y="26" width="18" height="22" rx="3" />
      <path d="M23 37h18M32 26v22" />
    </>
  ),
  presente: (
    <>
      <rect x="10" y="26" width="44" height="32" rx="3" />
      <rect x="6" y="18" width="52" height="10" rx="2" />
      <path d="M32 18v40" />
      <path d="M32 18c-6-10-18-10-14-2 2 3 8 2 14 2zM32 18c6-10 18-10 14-2-2 3-8 2-14 2z" />
    </>
  ),
  estrela: <path d="M32 6l7.6 16.4L58 24.6 44.6 37l3.4 18L32 46.4 16 55l3.4-18L6 24.6l18.4-2.2z" />,
  pinheiro: (
    <>
      <path d="M32 4l12 16h-7l11 14h-8l12 16H12l12-16h-8l11-14h-7z" />
      <path d="M28 50v10h8V50" />
    </>
  ),
  taca: (
    <>
      <path d="M22 6h20l-2 18a8 8 0 0 1-16 0z" />
      <path d="M32 32v20M24 58h16" />
      <path d="M25 16h14" opacity=".6" />
      <circle cx="30" cy="20" r="1" /><circle cx="35" cy="13" r="1" />
    </>
  ),
  meiaNoite: (
    <>
      <circle cx="32" cy="34" r="24" />
      <path d="M32 34V16M32 34l-6-10" />
      <path d="M26 6h12M32 6v4" />
    </>
  ),
  brilho: <path d="M32 4c2 16 12 26 28 28-16 2-26 12-28 28-2-16-12-26-28-28 16-2 26-12 28-28z" />,
}

const FLUTUANTES = [
  { tipo: "celular", x: 5, y: 12, t: 84, dur: 26, dx: 30, dy: -36, r0: -10, r1: 6 },
  { tipo: "fone", x: 86, y: 8, t: 74, dur: 31, dx: -24, dy: 40, r0: 6, r1: -5 },
  { tipo: "celularDeitado", x: 70, y: 48, t: 86, dur: 28, dx: 26, dy: -30, r0: -4, r1: 7 },
  { tipo: "carregador", x: 22, y: 70, t: 70, dur: 34, dx: -20, dy: -44, r0: 10, r1: -4 },
  { tipo: "relogio", x: 46, y: 22, t: 56, dur: 24, dx: 18, dy: 26, r0: -14, r1: 12 },
  { tipo: "chip", x: 4, y: 52, t: 52, dur: 29, dx: 22, dy: 34, r0: -6, r1: 8 },
  { tipo: "celular", x: 56, y: 82, t: 66, dur: 33, dx: -30, dy: -24, r0: 8, r1: -8 },
  { tipo: "fone", x: 93, y: 64, t: 58, dur: 22, dx: -16, dy: -30, r0: 10, r1: -10 },
  { tipo: "relogio", x: 36, y: 4, t: 50, dur: 36, dx: 14, dy: 30, r0: -10, r1: 4 },
]

// Na festa, alguns desenhos viram enfeites coloridos
const DOURADO = "hsl(44 92% 56%)"
const PRATA = "hsl(210 20% 72%)"
const TROCAS = {
  natal: { 1: ["presente", "hsl(356 75% 58%)"], 3: ["pinheiro", "hsl(145 55% 45%)"], 4: ["estrela", "hsl(44 95% 58%)"], 6: ["presente", "hsl(145 55% 45%)"], 8: ["estrela", "hsl(44 95% 58%)"] },
  anonovo: { 1: ["taca", DOURADO], 3: ["meiaNoite", PRATA], 4: ["brilho", DOURADO], 6: ["taca", PRATA], 8: ["brilho", "hsl(330 80% 66%)"] },
}

const CORES_CONFETE = [DOURADO, "hsl(44 70% 80%)", PRATA, "hsl(330 80% 66%)", "hsl(200 85% 62%)"]
const CONFETES = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 41) % 100,
  w: 4 + (i % 3) * 2,
  dur: 12 + ((i * 7) % 14),
  atraso: -((i * 11) % 26),
  dx: ((i * 53) % 140) - 70,
  giro: 360 + ((i * 97) % 540),
  cor: CORES_CONFETE[i % CORES_CONFETE.length],
}))

// Fogos: cada um explode num canto em tempos diferentes
const FOGOS = [
  { x: 14, y: 16, cor: DOURADO, atraso: 0 },
  { x: 78, y: 12, cor: "hsl(330 85% 66%)", atraso: 1.7 },
  { x: 52, y: 26, cor: "hsl(200 90% 64%)", atraso: 3.1 },
  { x: 90, y: 40, cor: PRATA, atraso: 4.4 },
  { x: 32, y: 8, cor: "hsl(44 95% 70%)", atraso: 5.6 },
]
const RAIOS = Array.from({ length: 12 }, (_, i) => i * 30)

const FLOCOS = Array.from({ length: 48 }, (_, i) => ({
  x: (i * 37) % 100,
  t: 2 + (i % 4),
  dur: 14 + ((i * 7) % 16),
  atraso: -((i * 13) % 30),
  dx: ((i * 53) % 120) - 60,
  op: 0.35 + (i % 5) * 0.12,
}))

function Desenho({ tipo }) {
  return (
    <svg viewBox="0 0 64 64" className="size-full" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {DESENHOS[tipo]}
    </svg>
  )
}

export const FundoLoja = memo(function FundoLoja() {
  const festa = useFesta()
  const natal = festa === "natal"
  const anoNovo = festa === "anonovo"
  return (
    <div className="loja-fundo" aria-hidden>
      {FLUTUANTES.map((d0, i) => {
        const troca = festa && TROCAS[festa][i]
        const d = troca ? { ...d0, tipo: troca[0] } : d0
        return (
          <div
            key={i}
            className={troca ? "loja-flutua loja-enfeite" : "loja-flutua"}
            style={{
              left: `${d.x}%`, top: `${d.y}%`, width: d.t, height: d.t,
              color: troca ? troca[1] : undefined,
              "--dur": `${d.dur}s`, "--atraso": `${-i * 3}s`, "--dx": `${d.dx}px`, "--dy": `${d.dy}px`, "--r0": `${d.r0}deg`, "--r1": `${d.r1}deg`,
            }}
          >
            <Desenho tipo={d.tipo} />
          </div>
        )
      })}
      {natal &&
        FLOCOS.map((f, i) => (
          <span
            key={`f${i}`}
            className="loja-floco"
            style={{ left: `${f.x}%`, width: f.t, height: f.t, opacity: f.op, "--dur": `${f.dur}s`, "--atraso": `${f.atraso}s`, "--dx": `${f.dx}px`, filter: f.t > 4 ? "blur(1px)" : "none" }}
          />
        ))}
      {anoNovo &&
        CONFETES.map((c, i) => (
          <span
            key={`c${i}`}
            className="loja-confete"
            style={{ left: `${c.x}%`, width: c.w, height: c.w * 1.8, background: c.cor, "--dur": `${c.dur}s`, "--atraso": `${c.atraso}s`, "--dx": `${c.dx}px`, "--giro": `${c.giro}deg` }}
          />
        ))}
      {anoNovo &&
        FOGOS.map((f, i) => (
          <span key={`fg${i}`} className="loja-fogo" style={{ left: `${f.x}%`, top: `${f.y}%`, color: f.cor, "--atraso": `${f.atraso}s` }}>
            {RAIOS.map((g) => (
              <i key={g} style={{ "--ang": `${g}deg` }} />
            ))}
          </span>
        ))}
    </div>
  )
})

const CORES_LUZ = {
  natal: ["hsl(356 80% 58%)", "hsl(145 60% 45%)", "hsl(44 95% 60%)", "hsl(210 90% 62%)"],
  anonovo: ["hsl(44 95% 60%)", "hsl(210 25% 85%)", "hsl(44 70% 82%)", "hsl(330 80% 68%)"],
}

/** Varal de luzinhas piscando (coloridas no Natal, douradas e prateadas no Ano Novo). */
export const Luzinhas = memo(function Luzinhas({ quantidade = 13, className = "", festa = "natal" }) {
  const cores = CORES_LUZ[festa] ?? CORES_LUZ.natal
  const largura = 300
  const passo = largura / (quantidade - 1)
  let fio = "M0 4"
  for (let i = 1; i < quantidade; i++) fio += ` Q${(i - 0.5) * passo} 16 ${i * passo} 4`
  return (
    <svg viewBox={`-6 0 ${largura + 12} 30`} preserveAspectRatio="none" className={`pointer-events-none h-6 w-full ${className}`} aria-hidden>
      <path d={fio} fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.2" />
      {Array.from({ length: quantidade }, (_, i) => {
        const cor = cores[i % cores.length]
        return (
          <g key={i} transform={`translate(${i * passo} 4)`}>
            <rect x="-1.6" y="0" width="3.2" height="3" rx="0.6" fill="currentColor" fillOpacity=".45" />
            <ellipse cx="0" cy="8" rx="3" ry="4.6" fill={cor} className="loja-luz" style={{ color: cor, animationDelay: `${(i % 3) * 0.6 + (i % 2) * 0.25}s` }} />
          </g>
        )
      })}
    </svg>
  )
})

/** Chapéu de festa de Ano Novo (por cima da logo). */
export function ChapeuFesta({ className = "" }) {
  return (
    <svg viewBox="0 0 48 56" className={`pointer-events-none ${className}`} aria-hidden>
      <path d="M24 4 L42 50 H6 Z" fill="hsl(44 92% 56%)" />
      <path d="M17 22 L31 22 M12 35 L36 35" stroke="hsl(216 50% 12%)" strokeWidth="3.5" strokeOpacity=".55" />
      <circle cx="16" cy="44" r="2" fill="hsl(330 80% 66%)" /><circle cx="27" cy="28" r="2" fill="hsl(200 85% 62%)" /><circle cx="32" cy="44" r="2" fill="white" />
      <circle cx="24" cy="5" r="4.5" fill="hsl(330 80% 66%)" />
      <rect x="3" y="48" width="42" height="6" rx="3" fill="hsl(44 70% 82%)" />
    </svg>
  )
}

/** Gorrinho de Papai Noel (por cima da logo). */
export function Gorro({ className = "" }) {
  return (
    <svg viewBox="0 0 64 48" className={`pointer-events-none ${className}`} aria-hidden>
      <path d="M8 38 C12 18 30 6 46 10 C54 12 58 22 56 30 L52 30 C50 24 46 20 40 22 C30 26 24 34 22 38 Z" fill="hsl(356 78% 54%)" />
      <rect x="4" y="34" width="36" height="10" rx="5" fill="hsl(40 40% 96%)" />
      <circle cx="55" cy="32" r="6" fill="hsl(40 40% 96%)" />
    </svg>
  )
}
