import { memo } from "react"
import { useNatal } from "@/lib/natal"

/**
 * Fundo animado da loja: celulares e acessórios em traço fino flutuando (sempre),
 * e no Natal (1/12 a 6/1) neve caindo + alguns desenhos viram presente, estrela e pinheiro.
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

// No Natal, alguns viram enfeites coloridos
const TROCA_NATAL = { 1: ["presente", "hsl(356 75% 58%)"], 3: ["pinheiro", "hsl(145 55% 45%)"], 4: ["estrela", "hsl(44 95% 58%)"], 6: ["presente", "hsl(145 55% 45%)"], 8: ["estrela", "hsl(44 95% 58%)"] }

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
  const natal = useNatal()
  return (
    <div className="loja-fundo" aria-hidden>
      {FLUTUANTES.map((d0, i) => {
        const troca = natal && TROCA_NATAL[i]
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
    </div>
  )
})

const CORES_LUZ = ["hsl(356 80% 58%)", "hsl(145 60% 45%)", "hsl(44 95% 60%)", "hsl(210 90% 62%)"]

/** Varal de luzinhas piscando. */
export const Luzinhas = memo(function Luzinhas({ quantidade = 13, className = "" }) {
  const largura = 300
  const passo = largura / (quantidade - 1)
  let fio = "M0 4"
  for (let i = 1; i < quantidade; i++) fio += ` Q${(i - 0.5) * passo} 16 ${i * passo} 4`
  return (
    <svg viewBox={`-6 0 ${largura + 12} 30`} preserveAspectRatio="none" className={`pointer-events-none h-6 w-full ${className}`} aria-hidden>
      <path d={fio} fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.2" />
      {Array.from({ length: quantidade }, (_, i) => {
        const cor = CORES_LUZ[i % CORES_LUZ.length]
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
