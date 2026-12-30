// Central de ajuda: primeiros passos (marca o que já fez), busca e o guia de cada tela.
import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { CheckCircle2, Circle, Search, ChevronDown } from "lucide-react"
import { Input } from "@/components/ui/input"
import { GUIAS, PRIMEIROS_PASSOS, lerPassosFeitos, salvarPassosFeitos } from "@/lib/ajuda"
import { GuiaConteudo } from "@/components/ajuda-tela"

export function Ajuda() {
  const [feitos, setFeitos] = useState(lerPassosFeitos)
  const [busca, setBusca] = useState("")
  const [aberto, setAberto] = useState(null)

  function alternar(id) {
    setFeitos((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      salvarPassosFeitos(n)
      return n
    })
  }

  const q = busca.trim().toLowerCase()
  const guias = useMemo(
    () => (!q ? GUIAS : GUIAS.filter((g) => [g.titulo, g.resumo, ...g.passos, ...(g.dicas ?? [])].join(" ").toLowerCase().includes(q))),
    [q]
  )
  const qtdFeitos = PRIMEIROS_PASSOS.filter((p) => feitos.has(p.id)).length

  return (
    <div className="space-y-6">
      <div>
        <p className="lg-eyebrow">Ajuda</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Central de ajuda</h1>
        <p className="text-sm text-muted-foreground">
          Como usar cada parte do sistema. Em qualquer tela, o botão <strong>"Como usar"</strong> lá em cima abre a explicação daquela tela.
        </p>
      </div>

      <section className="rounded-md border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Primeiros passos</h2>
          <span className="text-xs text-muted-foreground">{qtdFeitos} de {PRIMEIROS_PASSOS.length} feitos</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(qtdFeitos / PRIMEIROS_PASSOS.length) * 100}%` }} />
        </div>
        <ul className="mt-3 divide-y divide-border">
          {PRIMEIROS_PASSOS.map((p) => {
            const ok = feitos.has(p.id)
            return (
              <li key={p.id} className="flex items-start gap-3 py-2.5">
                <button type="button" onClick={() => alternar(p.id)} aria-pressed={ok} aria-label={ok ? "Desmarcar" : "Marcar como feito"} className="mt-0.5 shrink-0">
                  {ok ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <Circle className="h-5 w-5 text-muted-foreground" />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${ok ? "text-muted-foreground line-through" : ""}`}>{p.titulo}</p>
                  <p className="text-xs text-muted-foreground">{p.texto}</p>
                </div>
                {p.rota && (
                  <Link to={p.rota} className="shrink-0 text-xs font-medium text-primary hover:underline">{p.acao}</Link>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="O que você quer fazer? (ex: etiqueta, fechar caixa, garantia)" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
          {guias.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Nada encontrado. Tente outra palavra.</p>
          ) : (
            guias.map((g) => {
              const estaAberto = aberto === g.rota || (!!q && guias.length <= 3)
              return (
                <div key={g.rota}>
                  <button type="button" onClick={() => setAberto(estaAberto ? null : g.rota)} aria-expanded={estaAberto} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{g.titulo}</p>
                      <p className="text-xs text-muted-foreground">{g.resumo}</p>
                    </div>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${estaAberto ? "rotate-180" : ""}`} />
                  </button>
                  {estaAberto && (
                    <div className="space-y-3 px-4 pb-4">
                      <GuiaConteudo guia={g} />
                      <Link to={g.rota} className="inline-block text-xs font-medium text-primary hover:underline">Ir para {g.titulo} →</Link>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </section>
    </div>
  )
}
