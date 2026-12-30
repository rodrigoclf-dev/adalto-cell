import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight, Info } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { podeVerCustoLucro } from "@/lib/permissoes"

const moeda = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]
const pad = (n) => String(n).padStart(2, "0")

// Categorias que não são despesa do mês no DRE:
// - Estoque: compra de mercadoria já entra como custo (CMV) quando o produto é vendido.
// - Retirada: é o dono tirando lucro, aparece separado embaixo.
const FORA_DAS_DESPESAS = new Set(["Estoque"])

async function carregarMes(ano, mes) {
  const ini = `${ano}-${pad(mes + 1)}-01`
  const fimData = new Date(ano, mes + 1, 0)
  const fim = `${ano}-${pad(mes + 1)}-${pad(fimData.getDate())}`
  const iniTs = new Date(ano, mes, 1).toISOString()
  const fimTs = new Date(ano, mes + 1, 1).toISOString()

  const [resVendas, resLanc] = await Promise.all([
    supabase
      .from("vendas")
      .select("id, total, total_original, desconto, situacao, venda_itens(quantidade, custo_unitario)")
      .gte("criado_em", iniTs)
      .lt("criado_em", fimTs)
      .range(0, 9999),
    supabase
      .from("despesas")
      .select("tipo, valor, categoria, origem_tipo, status")
      .or(`and(data_vencimento.gte.${ini},data_vencimento.lte.${fim}),and(data_vencimento.is.null,criado_em.gte.${iniTs},criado_em.lt.${fimTs})`)
      .range(0, 9999),
  ])
  const erro = resVendas.error || resLanc.error
  if (erro) return { data: null, erro: erro.message }

  let bruta = 0
  let devolvido = 0
  let descontos = 0
  let cmv = 0
  let qtd = 0
  let semCusto = 0
  for (const v of resVendas.data ?? []) {
    const original = Number(v.total_original ?? v.total) || 0
    bruta += original + (Number(v.desconto) || 0)
    descontos += Number(v.desconto) || 0
    devolvido += original - (Number(v.total) || 0)
    if (v.situacao !== "cancelada") qtd += 1
    for (const i of v.venda_itens ?? []) {
      // venda_itens.quantidade já é reduzida na devolução, então o custo acompanha.
      if (i.custo_unitario == null) semCusto += 1
      cmv += (Number(i.custo_unitario) || 0) * (Number(i.quantidade) || 0)
    }
  }

  const despesasPorCategoria = {}
  let outrasReceitas = 0
  let retiradas = 0
  let pendentes = 0
  for (const l of resLanc.data ?? []) {
    const valor = Number(l.valor) || 0
    if (l.tipo === "receita") {
      if (l.origem_tipo !== "venda") outrasReceitas += valor
      continue
    }
    if (l.origem_tipo === "devolucao" || l.origem_tipo === "compra" || FORA_DAS_DESPESAS.has(l.categoria)) continue
    if (l.categoria === "Retirada") {
      retiradas += valor
      continue
    }
    if (l.status !== "Pago") pendentes += valor
    const cat = l.categoria || "Outros"
    despesasPorCategoria[cat] = (despesasPorCategoria[cat] ?? 0) + valor
  }

  const liquida = bruta - descontos - devolvido
  const lucroBruto = liquida - cmv
  const despesas = Object.values(despesasPorCategoria).reduce((s, n) => s + n, 0)
  const lucro = lucroBruto + outrasReceitas - despesas

  return {
    data: { bruta, descontos, devolvido, liquida, cmv, lucroBruto, despesasPorCategoria, despesas, outrasReceitas, lucro, retiradas, pendentes, qtd, semCusto },
    erro: null,
  }
}

function pct(parte, total) {
  if (!total) return ""
  return `${((parte / total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`
}

function Linha({ label, atual, anterior, base, nivel = 0, negativo, destaque }) {
  return (
    <div
      className={`grid grid-cols-[1fr_7rem_4rem] items-center gap-2 px-5 py-2 text-sm sm:grid-cols-[1fr_8rem_4rem_8rem] ${
        destaque ? "bg-muted/40 font-semibold" : ""
      }`}
    >
      <span className={nivel ? "pl-4 text-muted-foreground" : ""}>{label}</span>
      <span
        className="text-right font-mono tabular-nums"
        style={{ color: destaque && atual < 0 ? "var(--destructive)" : undefined }}
      >
        {negativo && atual ? "- " : ""}{moeda(atual)}
      </span>
      <span className="text-right text-xs text-muted-foreground tabular-nums">{pct(atual, base)}</span>
      <span className="hidden text-right font-mono text-xs tabular-nums text-muted-foreground sm:block">
        {anterior == null ? "" : `${negativo && anterior ? "- " : ""}${moeda(anterior)}`}
      </span>
    </div>
  )
}

// DRE simples: quanto vendeu, quanto custou o que foi vendido, as despesas e o lucro do mês.
export function Dre() {
  const { empresaId } = useEmpresa()
  const { operador } = useOperador()
  const hoje = new Date()
  const [ano, setAno] = useState(hoje.getFullYear())
  const [mes, setMes] = useState(hoje.getMonth())
  const [atual, setAtual] = useState(null)
  const [anterior, setAnterior] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const pode = podeVerCustoLucro(operador?.papel)

  useEffect(() => {
    if (!empresaId || !pode) return
    let cancelado = false
    setCarregando(true)
    const antAno = mes === 0 ? ano - 1 : ano
    const antMes = mes === 0 ? 11 : mes - 1
    Promise.all([carregarMes(ano, mes), carregarMes(antAno, antMes)]).then(([a, b]) => {
      if (cancelado) return
      setErro(a.erro ?? b.erro)
      setAtual(a.data)
      setAnterior(b.data)
      setCarregando(false)
    })
    return () => {
      cancelado = true
    }
  }, [empresaId, ano, mes, pode])

  function mudarMes(delta) {
    const d = new Date(ano, mes + delta, 1)
    setAno(d.getFullYear())
    setMes(d.getMonth())
  }

  if (!pode) return <p className="text-muted-foreground">Só o Dono vê o DRE, porque ele mostra custo e lucro.</p>

  const ehMesAtual = ano === hoje.getFullYear() && mes === hoje.getMonth()
  const categorias = atual
    ? [...new Set([...Object.keys(atual.despesasPorCategoria), ...Object.keys(anterior?.despesasPorCategoria ?? {})])].sort(
        (a, b) => (atual.despesasPorCategoria[b] ?? 0) - (atual.despesasPorCategoria[a] ?? 0)
      )
    : []

  return (
    <div className="lg-canvas space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="lg-eyebrow">Finanças</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">DRE</h1>
          <p className="mt-1 text-sm text-muted-foreground">O resultado do mês: vendas, custo do que saiu, despesas e lucro.</p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => mudarMes(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center font-medium capitalize">{MESES[mes]} {ano}</span>
          <Button variant="ghost" size="icon" aria-label="Próximo mês" disabled={ehMesAtual} onClick={() => mudarMes(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {carregando ? (
        <p className="text-muted-foreground">Calculando...</p>
      ) : erro ? (
        <p className="text-red-500">Erro ao calcular: {erro}</p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Receita líquida", atual.liquida, anterior?.liquida],
              ["Lucro bruto", atual.lucroBruto, anterior?.lucroBruto],
              ["Despesas", atual.despesas, anterior?.despesas],
              ["Lucro do mês", atual.lucro, anterior?.lucro],
            ].map(([label, v, ant]) => {
              const variacao = ant ? ((v - ant) / Math.abs(ant)) * 100 : null
              return (
                <div key={label} className="lg-solid rounded-2xl p-4">
                  <p className="text-xs font-medium text-muted-foreground">{label}</p>
                  <p className="mt-1 font-display text-xl font-semibold tabular-nums sm:text-2xl" style={{ color: v < 0 ? "var(--destructive)" : undefined }}>
                    {moeda(v)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {variacao == null ? "sem mês anterior" : `${variacao >= 0 ? "+" : ""}${variacao.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% que o mês passado`}
                  </p>
                </div>
              )
            })}
          </section>

          <div className="lg-glass overflow-hidden rounded-2xl">
            <div className="grid grid-cols-[1fr_7rem_4rem] gap-2 border-b border-border px-5 py-2 text-[11px] font-medium uppercase text-muted-foreground sm:grid-cols-[1fr_8rem_4rem_8rem]">
              <span>{atual.qtd} venda{atual.qtd === 1 ? "" : "s"}</span>
              <span className="text-right">Este mês</span>
              <span className="text-right">%</span>
              <span className="hidden text-right sm:block">Mês passado</span>
            </div>
            <Linha label="Receita bruta (preço de tabela)" atual={atual.bruta} anterior={anterior?.bruta} base={atual.liquida} />
            <Linha label="Descontos dados" atual={atual.descontos} anterior={anterior?.descontos} base={atual.liquida} nivel={1} negativo />
            <Linha label="Devoluções e cancelamentos" atual={atual.devolvido} anterior={anterior?.devolvido} base={atual.liquida} nivel={1} negativo />
            <Linha label="Receita líquida" atual={atual.liquida} anterior={anterior?.liquida} base={atual.liquida} destaque />
            <Linha label="Custo dos produtos vendidos" atual={atual.cmv} anterior={anterior?.cmv} base={atual.liquida} nivel={1} negativo />
            <Linha label="Lucro bruto" atual={atual.lucroBruto} anterior={anterior?.lucroBruto} base={atual.liquida} destaque />
            {atual.outrasReceitas > 0 || anterior?.outrasReceitas > 0 ? (
              <Linha label="Outras receitas" atual={atual.outrasReceitas} anterior={anterior?.outrasReceitas} base={atual.liquida} nivel={1} />
            ) : null}
            {categorias.length === 0 && (
              <p className="px-5 py-2 pl-9 text-sm text-muted-foreground">Nenhuma despesa lançada no mês.</p>
            )}
            {categorias.map((c) => (
              <Linha
                key={c}
                label={c}
                atual={atual.despesasPorCategoria[c] ?? 0}
                anterior={anterior?.despesasPorCategoria[c] ?? 0}
                base={atual.liquida}
                nivel={1}
                negativo
              />
            ))}
            <Linha label="Lucro do mês" atual={atual.lucro} anterior={anterior?.lucro} base={atual.liquida} destaque />
            {(atual.retiradas > 0 || anterior?.retiradas > 0) && (
              <Linha label="Retiradas do dono (fora do lucro)" atual={atual.retiradas} anterior={anterior?.retiradas} base={atual.liquida} nivel={1} />
            )}
          </div>

          <div className="flex gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div className="space-y-1">
              <p>As despesas contam pelo vencimento (ou pela data de lançamento, se não tiver vencimento), mesmo as que ainda não foram pagas{atual.pendentes ? `: ${moeda(atual.pendentes)} deste mês ainda estão em aberto` : ""}.</p>
              <p>Compra de mercadoria (categoria Estoque) não entra como despesa: ela vira custo quando o produto é vendido.</p>
              {atual.semCusto > 0 && <p>{atual.semCusto} item{atual.semCusto === 1 ? "" : "s"} vendido{atual.semCusto === 1 ? "" : "s"} sem custo cadastrado. Nesses o lucro aparece maior do que é.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
