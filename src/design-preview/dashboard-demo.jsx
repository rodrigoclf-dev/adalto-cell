import { useState } from "react"
import { AreaChart, Area, XAxis, YAxis, Tooltip as RTooltip, ResponsiveContainer, CartesianGrid } from "recharts"
import { Card } from "./ui"

/* ============================================================
   Aba "Fundação" — não é um dashboard funcional, é a linguagem
   visual em contexto: tipografia, superfícies/elevação e gráficos
   como componentes de demonstração. Dados fictícios, propositalmente
   sem virar uma tela cheia de conteúdo.
   ============================================================ */

const SERIE = [
  { dia: "1", valor: 32 }, { dia: "2", valor: 41 }, { dia: "3", valor: 38 },
  { dia: "4", valor: 55 }, { dia: "5", valor: 49 }, { dia: "6", valor: 62 },
  { dia: "7", valor: 58 }, { dia: "8", valor: 71 }, { dia: "9", valor: 66 },
  { dia: "10", valor: 78 }, { dia: "11", valor: 74 }, { dia: "12", valor: 85 },
  { dia: "13", valor: 81 }, { dia: "14", valor: 92 },
]

const BARRAS = [
  { rotulo: "Smartphones", valor: 82 },
  { rotulo: "Acessórios", valor: 61 },
  { rotulo: "Assistência", valor: 44 },
  { rotulo: "Outros", valor: 22 },
]

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="dp-card px-3.5 py-2.5" style={{ boxShadow: "var(--dp-shadow-md)" }}>
      <p className="text-[11px] text-[var(--dp-text-faint)]">Dia {label}</p>
      <p className="dp-mono mt-0.5 text-[14px] font-semibold text-[var(--dp-text)]">
        {payload[0].value} vendas
      </p>
    </div>
  )
}

function Ring({ percent, color, label, value }) {
  const r = 34
  const c = 2 * Math.PI * r
  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="relative h-24 w-24">
        <svg viewBox="0 0 80 80" className="dp-ring h-24 w-24">
          <circle cx="40" cy="40" r={r} fill="none" stroke="var(--dp-surface-3)" strokeWidth="8" />
          <circle
            cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c - (percent / 100) * c}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="dp-mono text-[15px] font-semibold text-[var(--dp-text)]">{value}</span>
        </div>
      </div>
      <span className="text-[12px] font-medium text-[var(--dp-text-muted)]">{label}</span>
    </div>
  )
}

export function DashboardDemo() {
  const [hoveredBar, setHoveredBar] = useState(null)

  return (
    <div className="dp-enter flex w-full flex-col gap-10 px-1 pb-16">
      {/* ---- tipografia: hierarquia por peso e tamanho, uma família só ---- */}
      <section className="flex flex-col gap-3">
        <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--dp-text-faint)]" style={{ letterSpacing: "0.06em" }}>
          Fundação — tipografia
        </p>
        <Card className="flex flex-col gap-4 p-8" hover={false}>
          <h2 className="dp-display text-[34px] font-semibold leading-tight text-[var(--dp-text)]">
            Clareza antes de conteúdo.
          </h2>
          <p className="max-w-lg text-[15px] leading-relaxed text-[var(--dp-text-muted)]">
            Um único peso de voz por nível — título, corpo e legenda — sustenta a hierarquia
            inteira sem precisar de cor, borda ou caixa alta em excesso.
          </p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-6 gap-y-2">
            <span className="dp-mono text-3xl font-semibold tracking-tight text-[var(--dp-text)]">Aa 128</span>
            <span className="text-[15px] text-[var(--dp-text)]">Corpo de texto — 15px</span>
            <span className="text-[13px] text-[var(--dp-text-muted)]">Texto secundário — 13px</span>
            <span className="text-[12px] uppercase tracking-wide text-[var(--dp-text-faint)]">Legenda — 12px</span>
          </div>
        </Card>
      </section>

      {/* ---- superfícies / elevação ---- */}
      <section className="flex flex-col gap-3">
        <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--dp-text-faint)]" style={{ letterSpacing: "0.06em" }}>
          Fundação — superfícies &amp; elevação
        </p>
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            { nome: "Canvas", cor: "var(--dp-canvas-2)", sombra: "none" },
            { nome: "Surface", cor: "var(--dp-surface)", sombra: "var(--dp-shadow-xs)" },
            { nome: "Elevado", cor: "var(--dp-surface)", sombra: "var(--dp-shadow-sm)" },
            { nome: "Flutuante", cor: "var(--dp-surface)", sombra: "var(--dp-shadow-md)" },
          ].map((s) => (
            <div key={s.nome} className="flex flex-col items-center gap-2.5 rounded-[var(--dp-radius-lg)] bg-[var(--dp-canvas)] p-5">
              <div
                className="dp-swatch h-16 w-full"
                style={{ background: s.cor, boxShadow: s.sombra, border: s.nome === "Canvas" ? "1px solid var(--dp-border-soft)" : undefined }}
              />
              <span className="text-[12px] font-medium text-[var(--dp-text-muted)]">{s.nome}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ---- gráficos como componentes de demonstração ---- */}
      <section className="flex flex-col gap-3">
        <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--dp-text-faint)]" style={{ letterSpacing: "0.06em" }}>
          Fundação — gráficos
        </p>

        <Card className="p-6" hover={false}>
          <div className="mb-1 flex items-baseline justify-between">
            <div>
              <p className="text-[13px] font-medium text-[var(--dp-text)]">Tendência — 14 dias</p>
              <p className="text-[12px] text-[var(--dp-text-faint)]">Dados fictícios · demonstração</p>
            </div>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={SERIE} margin={{ top: 16, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="dpAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--dp-signal)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--dp-signal)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--dp-border-soft)" />
                <XAxis dataKey="dia" tick={{ fontSize: 11, fill: "var(--dp-text-faint)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "var(--dp-text-faint)" }} axisLine={false} tickLine={false} width={28} />
                <RTooltip content={<CustomTooltip />} cursor={{ stroke: "var(--dp-border)", strokeWidth: 1 }} />
                <Area
                  type="monotone" dataKey="valor" stroke="var(--dp-signal)" strokeWidth={2.5}
                  fill="url(#dpAreaFill)" animationDuration={900} animationEasing="ease-out"
                  activeDot={{ r: 5, fill: "var(--dp-signal)", stroke: "var(--dp-surface)", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <div className="grid gap-3 sm:grid-cols-2">
          <Card className="flex items-center justify-around p-6" hover={false}>
            <Ring percent={72} color="var(--dp-signal)" value="72%" label="Meta do mês" />
            <Ring percent={44} color="var(--dp-money)" value="44%" label="Recorrência" />
            <Ring percent={90} color="var(--dp-stock)" value="90%" label="Satisfação" />
          </Card>

          <Card className="flex flex-col justify-center gap-3.5 p-6" hover={false}>
            <p className="text-[13px] font-medium text-[var(--dp-text)]">Por categoria</p>
            {BARRAS.map((b) => (
              <div
                key={b.rotulo}
                className="flex items-center gap-3"
                onMouseEnter={() => setHoveredBar(b.rotulo)}
                onMouseLeave={() => setHoveredBar(null)}
              >
                <span className="w-24 shrink-0 text-[12.5px] text-[var(--dp-text-muted)]">{b.rotulo}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--dp-surface-3)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${b.valor}%`,
                      background: "var(--dp-signal)",
                      transitionDuration: "var(--dp-dur-slow)",
                      transitionTimingFunction: "var(--dp-ease)",
                      opacity: hoveredBar && hoveredBar !== b.rotulo ? 0.35 : 1,
                    }}
                  />
                </div>
                <span className="dp-mono w-8 shrink-0 text-right text-[12px] text-[var(--dp-text-faint)]">{b.valor}</span>
              </div>
            ))}
          </Card>
        </div>
      </section>
    </div>
  )
}
