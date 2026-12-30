import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Trophy,
  PieChart as PieChartIcon,
  Flame,
  Users,
  Receipt,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  CalendarDays,
} from "lucide-react"
import { agruparPorDia, formatarDia, formatarMoeda } from "@/pages/agenda"
import { supabase } from "@/lib/supabase"
import { RelatoriosDetalhados } from "@/components/relatorios/relatorios-detalhados"

// ---------- conversões banco <-> front ----------

function statusDe(estoque) {
  if (estoque === 0) return "Esgotado"
  if (estoque <= 5) return "Estoque baixo"
  return "Em estoque"
}

function produtoParaFront(row) {
  return {
    id: row.id,
    nome: row.nome,
    categoria: row.categoria,
    modelo: row.modelo,
    precoCusto: Number(row.preco_custo),
    preco: Number(row.preco),
    estoque: row.estoque,
    status: statusDe(row.estoque),
  }
}

function vendaParaFront(row, clientesMap) {
  return {
    id: row.id,
    clienteId: row.cliente_id,
    clienteNome: clientesMap.get(row.cliente_id) ?? "Cliente removido",
    itens: (row.venda_itens ?? []).map((item) => ({
      produtoId: item.produto_id,
      nome: item.nome_produto,
      preco: Number(item.preco_unitario),
      custoUnitario: item.custo_unitario != null ? Number(item.custo_unitario) : 0,
      quantidade: item.quantidade,
    })),
    total: Number(row.total),
    data: row.criado_em,
  }
}

function compraParaFront(row) {
  return {
    id: row.id,
    produtoId: row.produto_id,
    produtoNome: row.produto_nome,
    fornecedor: row.fornecedor,
    valor: Number(row.total),
    data: row.criado_em,
  }
}

function despesaParaFront(row) {
  return {
    id: row.id,
    descricao: row.descricao,
    valor: Number(row.valor),
    categoria: row.categoria,
    data: row.criado_em,
  }
}

function iniciais(nome) {
  return nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase()
}

const CORES_CLIENTE = [
  "ring-violet-500/40 bg-violet-500/10 text-violet-400",
  "ring-blue-500/40 bg-blue-500/10 text-blue-400",
  "ring-emerald-500/40 bg-emerald-500/10 text-emerald-400",
  "ring-amber-500/40 bg-amber-500/10 text-amber-400",
  "ring-rose-500/40 bg-rose-500/10 text-rose-400",
]

const CORES_CATEGORIA_DESPESA = {
  Estoque: "#f59e0b",
  Contas: "#3b82f6",
  Retirada: "#f43f5e",
  Outros: "#71717a",
}

function pctDelta(atual, anterior) {
  if (!anterior) return atual ? 100 : 0
  return ((atual - anterior) / Math.abs(anterior)) * 100
}

function DeltaBadge({ valor }) {
  const positivo = valor >= 0
  const neutro = Math.abs(valor) < 0.5
  if (neutro) {
    return (
      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground">
        <Minus className="h-3 w-3" />
        estável
      </span>
    )
  }
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${positivo ? "text-teal-400" : "text-red-400"}`}>
      {positivo ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {Math.abs(valor).toFixed(0)}% vs mês passado
    </span>
  )
}

function KpiCard({ icon: Icon, corIcone, label, valor, delta, corValor }) {
  return (
    <Card className="card-glow border-border shadow-md">
      <CardContent className="pt-5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[0.7rem] font-medium uppercase leading-snug tracking-wide text-muted-foreground sm:text-xs">{label}</span>
          <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${corIcone}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <p className={`whitespace-nowrap text-[0.95rem] font-bold font-mono tabular-nums min-[400px]:text-lg sm:text-2xl ${corValor ?? ""}`}>R$ {formatarMoeda(valor)}</p>
        <DeltaBadge valor={delta} />
      </CardContent>
    </Card>
  )
}

function AreaTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null
  const entrou = payload.find((p) => p.dataKey === "entrou")?.value ?? 0
  const saiu = payload.find((p) => p.dataKey === "saiu")?.value ?? 0
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-lg space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold text-teal-400">+ R$ {formatarMoeda(entrou)}</p>
      <p className="text-sm font-semibold text-red-400">- R$ {formatarMoeda(saiu)}</p>
    </div>
  )
}

function PieTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const item = payload[0]
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-lg">
      <p className="text-xs text-muted-foreground">{item.name}</p>
      <p className="text-sm font-semibold">R$ {formatarMoeda(item.value)}</p>
    </div>
  )
}

function BarTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const item = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-lg">
      <p className="text-xs text-muted-foreground">{item.nome}</p>
      <p className="text-sm font-semibold">{item.quantidade} un. · R$ {formatarMoeda(item.total)}</p>
    </div>
  )
}

// mapa de calor estilo "contribuições" — uma célula por dia, cor conforme o
// lucro daquele dia. É a visão mais rápida de "quais dias foram bons".
function MapaDeCalor({ dias }) {
  const porDia = useMemo(() => new Map(dias.map((d) => [d.chave, d])), [dias])
  const maxAbsLucro = useMemo(
    () => Math.max(...dias.map((d) => Math.abs(d.lucro)), 1),
    [dias]
  )

  const semanas = useMemo(() => {
    const hoje = new Date()
    hoje.setHours(0, 0, 0, 0)
    const fimGrade = new Date(hoje)
    fimGrade.setDate(hoje.getDate() + (6 - hoje.getDay()))

    const TOTAL_SEMANAS = 14
    const inicioGrade = new Date(fimGrade)
    inicioGrade.setDate(fimGrade.getDate() - TOTAL_SEMANAS * 7 + 1)

    const cursor = new Date(inicioGrade)
    const colunas = []
    for (let s = 0; s < TOTAL_SEMANAS; s++) {
      const coluna = []
      for (let d = 0; d < 7; d++) {
        const chave = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(
          cursor.getDate()
        ).padStart(2, "0")}`
        coluna.push({ chave, futuro: cursor > hoje, dia: porDia.get(chave) })
        cursor.setDate(cursor.getDate() + 1)
      }
      colunas.push(coluna)
    }
    return colunas
  }, [porDia])

  function corCelula({ dia, futuro }) {
    if (futuro) return "invisible"
    if (!dia || dia.lucro === 0) return "bg-muted"
    const intensidade = Math.min(1, Math.abs(dia.lucro) / maxAbsLucro)
    const nivel = intensidade > 0.66 ? 3 : intensidade > 0.33 ? 2 : 1
    if (dia.lucro > 0) return ["", "bg-emerald-500/35", "bg-emerald-500/65", "bg-emerald-500"][nivel]
    return ["", "bg-red-500/35", "bg-red-500/65", "bg-red-500"][nivel]
  }

  const rotulosDiaSemana = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]

  return (
    <div className="flex items-start gap-2 overflow-x-auto pb-1">
      <div className="flex flex-col gap-[3px] pt-[1px] shrink-0">
        {rotulosDiaSemana.map((r, i) => (
          <span key={r} className={`h-3 text-[9px] leading-3 text-muted-foreground ${i % 2 === 0 ? "" : "opacity-0"}`}>
            {r.slice(0, 3)}
          </span>
        ))}
      </div>
      <div className="flex gap-[3px]">
        {semanas.map((coluna, i) => (
          <div key={i} className="flex flex-col gap-[3px]">
            {coluna.map((cel) => (
              <div
                key={cel.chave}
                title={cel.dia ? `${formatarDia(cel.chave)}: ${cel.dia.lucro >= 0 ? "+" : ""}R$ ${formatarMoeda(cel.dia.lucro)}` : undefined}
                className={`h-3 w-3 rounded-sm ${corCelula(cel)}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function Relatorios({ vendas, setVendas, compras, setCompras, despesas, setDespesas, produtos, setProdutos }) {
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [aba, setAba] = useState(() => localStorage.getItem("relatorios-aba") || "detalhados")

  function trocarAba(nova) {
    setAba(nova)
    localStorage.setItem("relatorios-aba", nova)
  }

  // A "Visão geral" carrega tudo de todas as vendas; só busca quando essa aba é aberta.
  const [visaoCarregada, setVisaoCarregada] = useState(false)
  useEffect(() => {
    if (aba === "visao" && !visaoCarregada) {
      setVisaoCarregada(true)
      carregarTudo()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba])

  async function carregarTudo() {
    setCarregando(true)

    const [clientesRes, vendasRes, comprasRes, despesasRes, produtosRes] = await Promise.all([
      supabase.from("clientes").select("id, nome"),
      supabase.from("vendas").select("*, venda_itens(*)"),
      supabase.from("compras").select("*").order("criado_em", { ascending: false }),
      supabase.from("despesas").select("*").eq("tipo", "despesa").order("criado_em", { ascending: false }),
      supabase.from("produtos").select("*"),
    ])

    if (clientesRes.error || vendasRes.error || comprasRes.error || despesasRes.error || produtosRes.error) {
      setErro(
        clientesRes.error?.message ??
          vendasRes.error?.message ??
          comprasRes.error?.message ??
          despesasRes.error?.message ??
          produtosRes.error?.message
      )
      setCarregando(false)
      return
    }

    const clientesMap = new Map(clientesRes.data.map((c) => [c.id, c.nome]))

    setVendas(vendasRes.data.map((row) => vendaParaFront(row, clientesMap)))
    setCompras(comprasRes.data.map(compraParaFront))
    setDespesas(despesasRes.data.map(despesaParaFront))
    setProdutos(produtosRes.data.map(produtoParaFront))
    setErro(null)
    setCarregando(false)
  }

  // ordem correta dos parâmetros é (vendas, despesas, compras)
  const dias = useMemo(() => agruparPorDia(vendas, despesas, compras), [vendas, despesas, compras])

  const diasPositivos = dias.filter((d) => d.lucro >= 0).length
  const diasNegativos = dias.filter((d) => d.lucro < 0).length

  const sequencia = useMemo(() => {
    if (dias.length === 0) return { tamanho: 0, positivo: true }
    const sinalAtual = dias[0].lucro >= 0
    let tamanho = 0
    for (const d of dias) {
      if ((d.lucro >= 0) !== sinalAtual) break
      tamanho++
    }
    return { tamanho, positivo: sinalAtual }
  }, [dias])

  // ---------- comparativo mês atual vs mês passado ----------
  const porMes = useMemo(() => {
    const mapa = {}
    for (const d of dias) {
      const chaveMes = d.chave.slice(0, 7)
      if (!mapa[chaveMes]) mapa[chaveMes] = { entrou: 0, saiu: 0, lucroBruto: 0, despesas: 0, lucroLiquido: 0, vendasCount: 0 }
      
      // Entrou: faturamento bruto (vendas)
      mapa[chaveMes].entrou += d.entrou
      
      // Saiu: custo das mercadorias vendidas (CMV) + compras de estoque
      // Na agruparPorDia, d.saiu já engloba compras e despesas.
      // Vamos separar para o DRE ficar pika:
      mapa[chaveMes].saiu += d.saiu
      
      // Cálculo de Lucro Bruto (Vendas - Custo das peças vendidas)
      // d.lucro na agruparPorDia é (entrou - saiu). 
      // Para o DRE, vamos considerar lucroLiquido o que sobra após TUDO.
      mapa[chaveMes].lucroLiquido += d.lucro
      
      mapa[chaveMes].vendasCount += d.vendas.length
    }
    return mapa
  }, [dias])

  const hoje = new Date()
  const chaveMesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`
  const mesPassadoData = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)
  const chaveMesPassado = `${mesPassadoData.getFullYear()}-${String(mesPassadoData.getMonth() + 1).padStart(2, "0")}`

  const vazio = { entrou: 0, saiu: 0, lucroLiquido: 0, vendasCount: 0 }
  const mesAtual = porMes[chaveMesAtual] ?? vazio
  const mesPassado = porMes[chaveMesPassado] ?? vazio

  const ticketAtual = mesAtual.vendasCount > 0 ? mesAtual.entrou / mesAtual.vendasCount : 0
  const ticketPassado = mesPassado.vendasCount > 0 ? mesPassado.entrou / mesPassado.vendasCount : 0

  // ---------- gráfico dos últimos 30 dias ----------
  const areaData = useMemo(() => {
    return dias
      .slice(0, 30)
      .slice()
      .reverse()
      .map((d) => {
        const [, mes, diaNum] = d.chave.split("-")
        return { label: `${diaNum}/${mes}`, entrou: d.entrou, saiu: d.saiu }
      })
  }, [dias])

  // ---------- ranking de produtos ----------
  const rankingProdutos = useMemo(() => {
    const mapa = {}
    for (const v of vendas) {
      for (const item of v.itens) {
        if (!mapa[item.nome]) mapa[item.nome] = { nome: item.nome, quantidade: 0, total: 0 }
        mapa[item.nome].quantidade += item.quantidade
        mapa[item.nome].total += item.preco * item.quantidade
      }
    }
    return Object.values(mapa)
      .sort((a, b) => b.quantidade - a.quantidade)
      .slice(0, 5)
  }, [vendas])

  // ---------- ranking de clientes ----------
  const rankingClientes = useMemo(() => {
    const mapa = {}
    for (const v of vendas) {
      const nome = v.clienteNome || "Cliente avulso"
      if (!mapa[nome]) mapa[nome] = { nome, total: 0, compras: 0 }
      mapa[nome].total += v.total
      mapa[nome].compras += 1
    }
    return Object.values(mapa)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
  }, [vendas])
  const maiorClienteTotal = rankingClientes[0]?.total ?? 1

  // ---------- despesas por categoria ----------
  const despesasPorCategoria = useMemo(() => {
    const mapa = {}
    for (const d of despesas) {
      mapa[d.categoria] = (mapa[d.categoria] ?? 0) + d.valor
    }
    return Object.entries(mapa).map(([categoria, valor]) => ({ name: categoria, value: valor }))
  }, [despesas])

  // ---------- margem por categoria de produto ----------
  const margemPorCategoria = useMemo(() => {
    if (!produtos || produtos.length === 0) return []
    const mapa = {}
    for (const p of produtos) {
      if (!mapa[p.categoria]) mapa[p.categoria] = { categoria: p.categoria, somaMargem: 0, count: 0 }
      const margem = p.preco ? ((p.preco - p.precoCusto) / p.preco) * 100 : 0
      mapa[p.categoria].somaMargem += margem
      mapa[p.categoria].count += 1
    }
    return Object.values(mapa).map((c) => ({
      categoria: c.categoria,
      margemMedia: Math.round(c.somaMargem / c.count),
    }))
  }, [produtos])

  const cabecalho = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="lg-eyebrow">Números da loja</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Relatórios</h1>
        <p className="text-sm text-muted-foreground">
          {aba === "detalhados" ? "Escolha um relatório, o período, e imprima ou exporte pro Excel" : "Painel visual da loja — comparativos, tendências e rankings"}
        </p>
      </div>
      <div role="tablist" className="flex gap-1 rounded-md border border-border bg-card p-1">
        {[["detalhados", "Relatórios"], ["visao", "Visão geral"]].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={aba === id}
            onClick={() => trocarAba(id)}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${aba === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )

  if (aba === "detalhados") {
    return (
      <div className="space-y-6">
        {cabecalho}
        <RelatoriosDetalhados />
      </div>
    )
  }

  if (carregando) {
    return <div className="space-y-6">{cabecalho}<p className="text-muted-foreground">Carregando relatórios...</p></div>
  }

  if (erro) {
    return <div className="space-y-6">{cabecalho}<p className="text-red-500">Erro ao carregar relatórios: {erro}</p></div>
  }

  return (
    <div className="space-y-6">
      {cabecalho}

      {sequencia.tamanho > 0 && (
        <div
          className={`relative overflow-hidden rounded-xl border p-5 ${
            sequencia.positivo
              ? "border-teal-500/30 bg-gradient-to-r from-teal-500/10 via-teal-500/5 to-transparent"
              : "border-red-500/30 bg-gradient-to-r from-red-500/10 via-red-500/5 to-transparent"
          }`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                sequencia.positivo
                  ? "bg-teal-500/15 text-teal-400 shadow-[0_0_20px_-2px_rgba(45,212,191,0.5)]"
                  : "bg-red-500/15 text-red-400 shadow-[0_0_20px_-2px_rgba(239,68,68,0.5)]"
              }`}
            >
              <Flame className="h-6 w-6" />
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-xs font-medium uppercase tracking-wide ${sequencia.positivo ? "text-teal-400" : "text-red-400"}`}>
                Sequência atual
              </p>
              <p className="font-bold text-lg truncate">
                {sequencia.tamanho} dia{sequencia.tamanho > 1 ? "s" : ""} seguido{sequencia.tamanho > 1 ? "s" : ""} no{" "}
                {sequencia.positivo ? "positivo" : "negativo"}
              </p>
            </div>
            <div className="text-right shrink-0">
              {sequencia.positivo ? (
                <TrendingUp className="h-8 w-8 text-teal-400" />
              ) : (
                <TrendingDown className="h-8 w-8 text-red-400" />
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard
          icon={Wallet}
          corIcone="bg-blue-500/15 text-blue-400"
          label="Faturamento no mês"
          valor={mesAtual.entrou}
          delta={pctDelta(mesAtual.entrou, mesPassado.entrou)}
        />
        <KpiCard
          icon={TrendingDown}
          corIcone="bg-red-500/15 text-red-400"
          label="Saídas e gastos"
          valor={mesAtual.saiu}
          delta={pctDelta(mesAtual.saiu, mesPassado.saiu)}
          corValor="text-red-400"
        />
        <KpiCard
          icon={TrendingUp}
          corIcone="bg-teal-500/15 text-teal-400"
          label="Lucro líquido real"
          valor={mesAtual.lucroLiquido}
          delta={pctDelta(mesAtual.lucroLiquido, mesPassado.lucroLiquido)}
          corValor={mesAtual.lucroLiquido >= 0 ? "text-teal-400" : "text-red-400"}
        />
        <KpiCard
          icon={Receipt}
          corIcone="bg-amber-500/15 text-amber-400"
          label="Ticket médio no mês"
          valor={ticketAtual}
          delta={pctDelta(ticketAtual, ticketPassado)}
        />
      </div>

      {/* --- NOVO: RESUMO DRE PIKA --- */}
      <Card className="border-border bg-zinc-900/50 card-glow overflow-hidden shadow-xl">
        <div className="bg-gradient-to-r from-zinc-800 to-transparent px-5 py-3 border-b border-white/5 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-100">Performance Financeira do Mês</h2>
        </div>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-center">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Total de Vendas</p>
              <p className="text-xl font-bold text-blue-400">R$ {formatarMoeda(mesAtual.entrou)}</p>
              <div className="flex items-center gap-1 text-[10px] text-zinc-500">
                <Receipt className="h-3 w-3" />
                <span>{mesAtual.vendasCount} operações</span>
              </div>
            </div>
            
            <div className="hidden md:block text-zinc-700 text-center">
              <Minus className="h-5 w-5 mx-auto" />
            </div>

            <div className="space-y-1">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Custos e Saídas</p>
              <p className="text-xl font-bold text-rose-400">R$ {formatarMoeda(mesAtual.saiu)}</p>
              <div className="flex items-center gap-1 text-[10px] text-zinc-500">
                <TrendingDown className="h-3 w-3" />
                <span>CMV + despesas fixas</span>
              </div>
            </div>

            <div className="bg-teal-500/5 border border-teal-500/20 rounded-xl p-4 text-center md:col-span-1 shadow-[inset_0_0_20px_rgba(45,212,191,0.05)]">
              <p className="text-xs text-teal-500 uppercase font-bold tracking-wider mb-1">Lucro Líquido no Bolso</p>
              <p className="text-3xl font-black text-teal-400 font-mono tabular-nums">
                R$ {formatarMoeda(mesAtual.lucroLiquido)}
              </p>
              <p className="text-[10px] text-teal-500/60 mt-1">Margem final: {mesAtual.entrou > 0 ? ((mesAtual.lucroLiquido / mesAtual.entrou) * 100).toFixed(1) : 0}%</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="card-glow border-border shadow-md">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-teal-400" />
            Entradas x saídas — últimos 30 dias
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            {areaData.length === 0 ? (
              <p className="text-sm text-muted-foreground py-16 text-center">Sem movimento suficiente ainda.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={areaData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="corEntrada" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2dd4bf" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#2dd4bf" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="corSaida" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="var(--muted-foreground)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${v / 1000}k`}
                  />
                  <Tooltip content={<AreaTooltip />} />
                  <Area type="monotone" dataKey="entrou" stroke="#2dd4bf" strokeWidth={2} fill="url(#corEntrada)" />
                  <Area type="monotone" dataKey="saiu" stroke="#ef4444" strokeWidth={2} fill="url(#corSaida)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="card-glow border-border shadow-md">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-violet-400" />
            Mapa de calor — lucro diário
          </CardTitle>
        </CardHeader>
        <CardContent>
          {dias.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Sem lançamentos suficientes ainda.</p>
          ) : (
            <>
              <MapaDeCalor dias={dias} />
              <div className="flex items-center justify-between mt-3 text-xs text-muted-foreground">
                <span>
                  <strong className="text-teal-400">{diasPositivos}</strong> dias positivos ·{" "}
                  <strong className="text-red-400">{diasNegativos}</strong> negativos
                </span>
                <span className="flex items-center gap-1.5">
                  Menos
                  <span className="h-2.5 w-2.5 rounded-sm bg-muted" />
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/35" />
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/65" />
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                  Mais
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="card-glow border-border shadow-md">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-amber-400" />
              Despesas por categoria
            </CardTitle>
          </CardHeader>
          <CardContent>
            {despesasPorCategoria.length === 0 ? (
              <p className="text-sm text-muted-foreground py-14 text-center">Nenhuma despesa registrada ainda.</p>
            ) : (
              <div className="flex items-center gap-4">
                <div className="h-44 w-44 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={despesasPorCategoria} dataKey="value" nameKey="name" innerRadius={45} outerRadius={70} paddingAngle={2}>
                        {despesasPorCategoria.map((entry) => (
                          <Cell key={entry.name} fill={CORES_CATEGORIA_DESPESA[entry.name] ?? "#71717a"} />
                        ))}
                      </Pie>
                      <Tooltip content={<PieTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2 min-w-0 flex-1">
                  {despesasPorCategoria.map((c) => (
                    <div key={c.name} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: CORES_CATEGORIA_DESPESA[c.name] ?? "#71717a" }}
                        />
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-muted-foreground shrink-0">
                        R$ {formatarMoeda(c.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="card-glow border-border shadow-md">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              Produtos mais vendidos
            </CardTitle>
          </CardHeader>
          <CardContent>
            {rankingProdutos.length === 0 ? (
              <p className="text-sm text-muted-foreground py-14 text-center">Nenhuma venda registrada ainda.</p>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rankingProdutos} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis type="number" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      type="category"
                      dataKey="nome"
                      stroke="var(--muted-foreground)"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      width={90}
                    />
                    <Tooltip content={<BarTooltip />} cursor={{ fill: "var(--muted)", opacity: 0.3 }} />
                    <Bar dataKey="quantidade" fill="#fbbf24" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="card-glow border-border shadow-md">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-violet-400" />
              Top clientes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0">
            {rankingClientes.map((c, i) => {
              const cor = CORES_CLIENTE[i % CORES_CLIENTE.length]
              return (
                <div key={c.nome} className="border-t border-dashed border-border first:border-t-0 py-3 flex items-center gap-3">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-2 font-bold text-xs ${cor}`}>
                    {iniciais(c.nome)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium truncate">{c.nome}</span>
                      <span className="font-mono tabular-nums text-muted-foreground shrink-0">
                        R$ {formatarMoeda(c.total)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden mt-1.5">
                      <div
                        className="h-full rounded-full bg-violet-400"
                        style={{ width: `${(c.total / maiorClienteTotal) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
            {rankingClientes.length === 0 && (
              <p className="text-sm text-muted-foreground py-14 text-center">Nenhuma venda registrada ainda.</p>
            )}
          </CardContent>
        </Card>

        <Card className="card-glow border-border shadow-md">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-teal-400" />
              Margem média por categoria
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0">
            {margemPorCategoria.map((c) => (
              <div
                key={c.categoria}
                className="border-t border-dashed border-border first:border-t-0 py-3 flex items-center justify-between"
              >
                <span className="text-sm font-medium">{c.categoria}</span>
                <Badge className="bg-teal-500/10 text-teal-400 border-teal-500/20 font-mono">
                  {c.margemMedia}% de margem
                </Badge>
              </div>
            ))}
            {margemPorCategoria.length === 0 && (
              <p className="text-sm text-muted-foreground py-14 text-center">Cadastre produtos com custo pra ver isso aqui.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}