// Cartão de número (KPI) usado em todas as telas — um só, pra tudo ter a
// mesma cara. Aceita o jeito antigo de passar a cor ("bg-blue-500/10
// text-blue-500") e converte pra uma cor do tema.

const TONS = {
  blue: "var(--signal)",
  sky: "var(--signal)",
  indigo: "var(--signal)",
  cyan: "var(--signal-2)",
  teal: "var(--signal-2)",
  violet: "var(--etapa-entregue)",
  purple: "var(--etapa-entregue)",
  fuchsia: "var(--etapa-entregue)",
  amber: "var(--etapa-peca)",
  orange: "var(--etapa-peca)",
  yellow: "var(--etapa-peca)",
  emerald: "var(--etapa-pronto)",
  green: "var(--etapa-pronto)",
  rose: "var(--etapa-cancelado)",
  red: "var(--etapa-cancelado)",
  pink: "var(--etapa-cancelado)",
  slate: "var(--etapa-avaliacao)",
  zinc: "var(--etapa-avaliacao)",
  gray: "var(--etapa-avaliacao)",
}

function tomDe(classes = "") {
  const cor = String(classes).match(/text-([a-z]+)-\d00/)?.[1]
  return TONS[cor] ?? "var(--signal)"
}

export function StatCard({ icon: Icon, label, valor, sub, colorClasses, cor }) {
  return (
    <div className="kpi" style={{ "--tom": tomDe(colorClasses ?? cor) }}>
      <div className="flex items-start justify-between gap-2">
        <p className="kpi-label">{label}</p>
        {Icon && (
          <span className="kpi-icon">
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className="kpi-num">{valor}</p>
      {sub && <p className="kpi-sub">{sub}</p>}
    </div>
  )
}
