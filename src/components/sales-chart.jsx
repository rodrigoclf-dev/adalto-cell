import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"

function CustomTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-lg">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-semibold text-foreground">
          R$ {payload[0].value.toLocaleString("pt-BR")}
        </p>
      </div>
    )
  }
  return null
}

// "data" é um array de { dia: "Seg", vendas: 1200 } — vem da página Dashboard,
// calculado a partir das vendas reais dos últimos 7 dias. Sem Card/borda
// própria: este componente vive dentro da superfície de vidro do painel
// de insights do Dashboard.
export function SalesChart({ data }) {
  const totalSemana = data.reduce((total, dia) => total + dia.vendas, 0)

  return (
    <div className="dashboard-chart-card h-full">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold">Vendas dos últimos 7 dias</p>
          <p className="mt-1 text-xs text-muted-foreground">Acompanhe o ritmo recente da loja</p>
        </div>
        <span className="font-mono-num shrink-0 text-sm font-semibold text-foreground">R$ {totalSemana.toLocaleString("pt-BR")}</span>
      </div>
      <div className="mt-4 h-52 w-full sm:h-60">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 8, left: -4, bottom: 0 }}>
            <defs>
              <linearGradient id="colorVendas" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--signal)" stopOpacity={0.45} />
                <stop offset="95%" stopColor="var(--signal)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="dia"
              stroke="var(--muted-foreground)"
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              stroke="var(--muted-foreground)"
              fontSize={12}
              tickLine={false}
              axisLine={false}
              width={38}
              tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k` : `${v}`)}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ stroke: "var(--border)", strokeWidth: 1 }} />
            <Area
              type="monotone"
              dataKey="vendas"
              stroke="var(--signal)"
              strokeWidth={2.5}
              fill="url(#colorVendas)"
              animationDuration={700}
              animationEasing="ease-out"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
