import { useState, useEffect } from "react"
import { Link } from "react-router-dom"
import {
  TrendingUp,
  TrendingDown,
  Boxes,
  Package,
  PackageX,
  Wrench,
  UserPlus,
  PartyPopper,
  Target,
  ShoppingCart,
  FileSignature,
  ArrowRight,
  ArrowUpRight,
  Plus,
  Receipt,
  ClipboardPlus,
  Sparkles,
  Smartphone,
  Hourglass,
} from "lucide-react"
import { SalesChart } from "@/components/sales-chart"
import { supabase } from "@/lib/supabase"
import { useCustoVisibility } from "@/contexts/custo-visibility"
import { useEmpresa } from "@/contexts/empresa-context"

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]

function chaveDoDia(iso) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function formatBRL(v) {
  return `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`
}

// Lucro real de uma venda: soma (preço - custo) x quantidade de cada item
// (mesma lógica de vendas.jsx, precisa vir junto do join com venda_itens)
function lucroDaVenda(venda) {
  return (venda.itens ?? []).reduce(
    (acc, item) => acc + (item.preco - (item.custoUnitario ?? 0)) * item.quantidade,
    0
  )
}

function saudacao() {
  const hora = new Date().getHours()
  if (hora < 12) return "Bom dia"
  if (hora < 18) return "Boa tarde"
  return "Boa noite"
}

// Chip de variação percentual vs. período anterior — some silenciosamente
// quando não há base de comparação (ex.: nada vendido ontem), em vez de
// mostrar um "+∞%" sem sentido ou inventar um número.
function DeltaChip({ percentual }) {
  if (percentual === null) return null
  const positivo = percentual >= 0
  const Icone = positivo ? TrendingUp : TrendingDown
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
        positivo ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-red-500/10 text-red-500"
      }`}
    >
      <Icone className="h-3 w-3" />
      {positivo ? "+" : ""}
      {percentual}%
    </span>
  )
}

export function Dashboard({ setVendas, setProdutos }) {
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const { custoVisivel } = useCustoVisibility()
  const { empresaId } = useEmpresa()
  const [vendas, setVendasLocal] = useState([])
  const [produtos, setProdutosLocal] = useState([])
  const [compras, setComprasLocal] = useState([])
  const [despesas, setDespesasLocal] = useState([])
  const [clientesMap, setClientesMap] = useState(new Map())
  const [ordensServico, setOrdensServico] = useState([])
  const [clientesCriadoEm, setClientesCriadoEm] = useState([])
  const [notasPendentes, setNotasPendentes] = useState([])
  const [nomeLoja, setNomeLoja] = useState("")
  const [estoqueMinimo, setEstoqueMinimo] = useState(5)
  const [metaMensal, setMetaMensal] = useState(0)

  useEffect(() => {
    carregarTudo()
  }, [empresaId])

  async function carregarTudo() {
    setCarregando(true)

    if (!empresaId) {
      setCarregando(false)
      return
    }

    const [clientesRes, vendasRes, produtosRes, comprasRes, despesasRes, ordensRes, configRes, notasRes] =
      await Promise.all([
        supabase.from("clientes").select("id, nome, criado_em"),
        supabase.from("vendas").select("*, venda_itens(*)"),
        supabase.from("produtos").select("*"),
        supabase.from("compras").select("total, criado_em"),
        supabase.from("despesas").select("valor, criado_em").eq("tipo", "despesa"),
        supabase.from("ordens_servico").select("status, criado_em"),
        supabase.from("configuracoes").select("nome_loja, estoque_minimo, meta_mensal").eq("empresa_id", empresaId).maybeSingle(),
        // Só as parcelas em aberto interessam ao dashboard (cobrança em
        // atraso) — não precisamos das já pagas aqui. Se a tabela ainda não
        // existir pra essa empresa ou a policy negar, tratamos como lista
        // vazia (ver checagem de notasRes.error abaixo) em vez de quebrar
        // o resto do dashboard.
        supabase
          .from("notas_promissorias")
          .select("id, nome_devedor, valor, data_vencimento, status")
          .eq("status", "Pendente")
          .order("data_vencimento", { ascending: true }),
      ])

    if (clientesRes.error || vendasRes.error || produtosRes.error || comprasRes.error) {
      setErro(
        clientesRes.error?.message ??
          vendasRes.error?.message ??
          produtosRes.error?.message ??
          comprasRes.error?.message
      )
      setCarregando(false)
      return
    }

    setOrdensServico(ordensRes.data ?? [])
    setClientesCriadoEm(clientesRes.data ?? [])
    setNotasPendentes(notasRes.error ? [] : notasRes.data ?? [])
    setNomeLoja(configRes.data?.nome_loja ?? "")
    setEstoqueMinimo(configRes.data?.estoque_minimo ?? 5)
    setMetaMensal(Number(configRes.data?.meta_mensal ?? 0))

    const mapaClientes = new Map(clientesRes.data.map((c) => [c.id, c.nome]))
    const vendasCarregadas = vendasRes.data.map((row) => ({
      id: row.id,
      clienteId: row.cliente_id,
      clienteNome: mapaClientes.get(row.cliente_id) ?? "Cliente removido",
      total: Number(row.total),
      itens: (row.venda_itens ?? []).map((item) => ({
        preco: Number(item.preco_unitario),
        custoUnitario: item.custo_unitario != null ? Number(item.custo_unitario) : 0,
        quantidade: item.quantidade,
      })),
      data: row.criado_em,
    }))
    const produtosCarregados = produtosRes.data.map((row) => ({
      id: row.id,
      nome: row.nome,
      estoque: row.estoque,
    }))
    const comprasCarregadas = comprasRes.data.map((row) => ({
      total: Number(row.total),
      data: row.criado_em,
    }))
    const despesasCarregadas = (despesasRes.data ?? []).map((row) => ({
      valor: Number(row.valor),
      data: row.criado_em,
    }))

    setClientesMap(mapaClientes)
    setVendasLocal(vendasCarregadas)
    setProdutosLocal(produtosCarregados)
    setComprasLocal(comprasCarregadas)
    setDespesasLocal(despesasCarregadas)

    // também atualiza o estado global do App.jsx, pra outras páginas já
    // começarem com dado fresco se o usuário entrar direto pelo Dashboard
    if (setVendas) {
      setVendas(
        vendasRes.data.map((row) => ({
          id: row.id,
          clienteId: row.cliente_id,
          clienteNome: mapaClientes.get(row.cliente_id) ?? "Cliente removido",
          // Com os itens: antes ia vazio e as outras telas calculavam lucro/conserto errado.
          itens: (row.venda_itens ?? []).map((item) => ({
            produtoId: item.produto_id,
            nome: item.nome_produto,
            preco: Number(item.preco_unitario),
            custoUnitario: item.custo_unitario != null ? Number(item.custo_unitario) : 0,
            quantidade: item.quantidade,
          })),
          total: Number(row.total),
          formaPagamento: row.forma_pagamento,
          data: row.criado_em,
        }))
      )
    }
    if (setProdutos) {
      setProdutos(
        produtosRes.data.map((row) => ({
          id: row.id,
          nome: row.nome,
          categoria: row.categoria,
          modelo: row.modelo,
          precoCusto: Number(row.preco_custo),
          preco: Number(row.preco),
          estoque: row.estoque,
          status: row.estoque === 0 ? "Esgotado" : row.estoque <= 5 ? "Estoque baixo" : "Em estoque",
        }))
      )
    }

    setErro(null)
    setCarregando(false)
  }

  // ---------- tempo ----------
  const agora = new Date()
  const hojeChave = chaveDoDia(agora.toISOString())
  const ontem = new Date(agora)
  ontem.setDate(agora.getDate() - 1)
  const ontemChave = chaveDoDia(ontem.toISOString())

  // ---------- hoje ----------
  const totalHoje = vendas.filter((v) => chaveDoDia(v.data) === hojeChave).reduce((acc, v) => acc + v.total, 0)
  const totalOntem = vendas.filter((v) => chaveDoDia(v.data) === ontemChave).reduce((acc, v) => acc + v.total, 0)
  const variacaoHoje = totalOntem > 0 ? Math.round(((totalHoje - totalOntem) / totalOntem) * 100) : null

  const lucroHoje = vendas.filter((v) => chaveDoDia(v.data) === hojeChave).reduce((acc, v) => acc + lucroDaVenda(v), 0)

  // saldo real do dia: lucro das vendas (que já desconta o custo de cada
  // item) menos as despesas operacionais do dia (aluguel, contas etc.).
  // Compras de estoque NÃO entram aqui: o custo do produto comprado só
  // afeta o lucro quando ele é vendido (via lucroDaVenda) — descontar a
  // compra de novo aqui contaria o mesmo custo duas vezes. Essa é a mesma
  // lógica que a página Agenda já usa (agruparPorDia).
  const despesaHoje = despesas.filter((d) => chaveDoDia(d.data) === hojeChave).reduce((acc, d) => acc + d.valor, 0)
  const saldoHoje = lucroHoje - despesaHoje

  // ---------- mês, comparado ao mesmo trecho do mês anterior ----------
  const totalMes = vendas
    .filter((v) => {
      const d = new Date(v.data)
      return d.getFullYear() === agora.getFullYear() && d.getMonth() === agora.getMonth()
    })
    .reduce((acc, v) => acc + v.total, 0)

  const inicioMesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1)
  const fimComparavelMesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, agora.getDate() + 1)
  const totalMesAnteriorComparavel = vendas
    .filter((v) => {
      const d = new Date(v.data)
      return d >= inicioMesAnterior && d < fimComparavelMesAnterior
    })
    .reduce((acc, v) => acc + v.total, 0)
  const variacaoMes =
    totalMesAnteriorComparavel > 0
      ? Math.round(((totalMes - totalMesAnteriorComparavel) / totalMesAnteriorComparavel) * 100)
      : null

  const totalEstoque = produtos.reduce((acc, p) => acc + p.estoque, 0)

  // painel de metas: % do mês atingido e quantos dias faltam pro fim do mês
  const percentualMeta = metaMensal > 0 ? Math.min(100, Math.round((totalMes / metaMensal) * 100)) : 0
  const faltaMeta = Math.max(0, metaMensal - totalMes)
  const ultimoDiaMes = new Date(agora.getFullYear(), agora.getMonth() + 1, 0).getDate()
  const diasRestantesMes = ultimoDiaMes - agora.getDate()
  const metaBatida = metaMensal > 0 && totalMes >= metaMensal

  // últimos 7 dias (hoje incluso), do mais antigo pro mais recente
  const dadosGrafico = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    const chave = chaveDoDia(d.toISOString())
    const totalDoDia = vendas.filter((v) => chaveDoDia(v.data) === chave).reduce((acc, v) => acc + v.total, 0)
    return { dia: DIAS_SEMANA[d.getDay()], vendas: totalDoDia }
  })

  const ultimasVendas = vendas
    .slice()
    .sort((a, b) => new Date(b.data) - new Date(a.data))
    .slice(0, 5)

  // ---------- o que precisa de atenção ----------
  const produtosZerados = produtos.filter((p) => p.estoque === 0)
  const produtosBaixos = produtos.filter((p) => p.estoque > 0 && p.estoque <= estoqueMinimo)

  const osAbertas = ordensServico.filter((o) => o.status !== "Entregue" && o.status !== "Cancelado").length
  const osAguardandoPeca = ordensServico.filter((o) => o.status === "Aguardando peça").length
  const osProntas = ordensServico.filter((o) => o.status === "Pronto p/ retirada").length

  // Bancada: quantas OS em cada etapa (mesmas cores do quadro da Assistência)
  const etapasBancada = [
    { status: "Aguardando avaliação", curto: "Avaliação", cor: "var(--etapa-avaliacao)" },
    { status: "Aguardando peça", curto: "Peça", cor: "var(--etapa-peca)" },
    { status: "Em conserto", curto: "Bancada", cor: "var(--etapa-conserto)" },
    { status: "Pronto p/ retirada", curto: "Pronto", cor: "var(--etapa-pronto)" },
  ].map((e) => ({ ...e, qtd: ordensServico.filter((o) => o.status === e.status).length }))
  const totalBancada = etapasBancada.reduce((acc, e) => acc + e.qtd, 0)
  const diasDesde = (iso) => (iso ? Math.floor((agora - new Date(iso)) / 86400000) : 0)
  const osParadas = ordensServico.filter(
    (o) => o.status !== "Entregue" && o.status !== "Cancelado" && o.status !== "Pronto p/ retirada" && diasDesde(o.criado_em) >= 7
  ).length

  const hojeISO = agora.toISOString().slice(0, 10)
  const notasAtrasadas = notasPendentes.filter((n) => n.data_vencimento && n.data_vencimento < hojeISO)
  const valorNotasAtrasadas = notasAtrasadas.reduce((acc, n) => acc + Number(n.valor), 0)

  const clientesNovosHoje = clientesCriadoEm.filter(
    (c) => c.criado_em && chaveDoDia(c.criado_em) === hojeChave
  ).length

  const primeiroNome = nomeLoja ? nomeLoja.split(" ")[0] : ""

  // Lista inteligente: só entra o que realmente precisa de uma decisão do
  // dono agora. Cada item já carrega pra onde resolver o problema.
  const atencaoItens = [
    produtosZerados.length > 0 && {
      id: "zerados",
      icon: PackageX,
      tone: "text-red-500 bg-red-500/10",
      titulo: produtosZerados.length === 1 ? "1 produto sem estoque" : `${produtosZerados.length} produtos sem estoque`,
      detalhe: produtosZerados
        .slice(0, 2)
        .map((p) => p.nome)
        .join(", ") + (produtosZerados.length > 2 ? "…" : ""),
      href: "/produtos",
    },
    produtosBaixos.length > 0 && {
      id: "baixos",
      icon: Package,
      tone: "text-amber-500 bg-amber-500/10",
      titulo: produtosBaixos.length === 1 ? "1 produto acabando" : `${produtosBaixos.length} produtos acabando`,
      detalhe: produtosBaixos
        .slice(0, 2)
        .map((p) => p.nome)
        .join(", ") + (produtosBaixos.length > 2 ? "…" : ""),
      href: "/produtos",
    },
    osProntas > 0 && {
      id: "prontas",
      icon: Smartphone,
      tone: "text-emerald-500 bg-emerald-500/10",
      titulo: osProntas === 1 ? "1 aparelho pronto esperando o cliente" : `${osProntas} aparelhos prontos esperando o cliente`,
      detalhe: "Avise pelo WhatsApp que já pode buscar",
      href: "/assistencia",
    },
    osParadas > 0 && {
      id: "paradas",
      icon: Hourglass,
      tone: "text-red-500 bg-red-500/10",
      titulo: osParadas === 1 ? "1 OS parada há mais de 7 dias" : `${osParadas} OS paradas há mais de 7 dias`,
      detalhe: "Veja o que está travando na bancada",
      href: "/assistencia",
    },
    osAguardandoPeca > 0 && {
      id: "peca",
      icon: Wrench,
      tone: "text-blue-500 bg-blue-500/10",
      titulo: osAguardandoPeca === 1 ? "1 OS aguardando peça" : `${osAguardandoPeca} OS aguardando peça`,
      detalhe: "Acompanhe o prazo com o cliente",
      href: "/assistencia",
    },
    notasAtrasadas.length > 0 && {
      id: "notas",
      icon: FileSignature,
      tone: "text-red-500 bg-red-500/10",
      titulo: notasAtrasadas.length === 1 ? "1 parcela atrasada" : `${notasAtrasadas.length} parcelas atrasadas`,
      detalhe: `${formatBRL(valorNotasAtrasadas)} em cobrança`,
      href: "/notas-promissorias",
    },
  ].filter(Boolean)

  const tudoTranquilo = atencaoItens.length === 0

  const acoesRapidas = [
    { label: "Nova venda", icon: ShoppingCart, href: "/vendas" },
    { label: "Nova OS", icon: ClipboardPlus, href: "/assistencia" },
    { label: "Novo produto", icon: Plus, href: "/produtos" },
    { label: "Registrar despesa", icon: Receipt, href: "/agenda" },
  ]

  if (carregando) {
    return <p className="text-muted-foreground">Carregando dashboard...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar dashboard: {erro}</p>
  }

  return (
    <div className="lg-canvas space-y-9 xl:space-y-10">
      {/* cabeçalho — sem moldura, muito espaço negativo ao redor */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 animate-in fade-in-0 slide-in-from-bottom-2 duration-500">
        <div>
          <p className="lg-eyebrow">Visão geral</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
            {saudacao()}
            {primeiroNome ? <>, <span className="nome-destaque">{primeiroNome}</span></> : ""}
          </h1>
        </div>
        <p className="lg-date text-sm text-muted-foreground">
          {agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
        </p>
      </div>

      {/* hero + satélites — uma superfície com presença de verdade, cercada
          por informações menores, em vez de uma grade de cards iguais */}
      <div className="dash-hero-row animate-in fade-in-0 slide-in-from-bottom-2 duration-500" style={{ animationDelay: "40ms" }}>
        <section className="dash-hero lg-glass trace-line">
          <div className="flex items-center justify-between gap-3">
            <p className="dash-hero-kicker">Operação de hoje</p>
            <span className="dash-hero-status inline-flex items-center gap-1.5">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--signal)] opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--signal)]" />
              </span>
              Atualizado agora
            </span>
          </div>
          <p className="mt-6 text-sm font-medium text-muted-foreground">Vendas de hoje</p>
          <div className="mt-1 flex flex-wrap items-end gap-3">
            <p
              className={`dash-hero-figure font-display font-bold tabular-nums transition-all duration-300 ${
                !custoVisivel ? "text-muted-foreground" : "text-foreground"
              }`}
            >
              {custoVisivel ? formatBRL(totalHoje) : "••••"}
            </p>
            {custoVisivel && <DeltaChip percentual={variacaoHoje} />}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
            {custoVisivel ? (
              <>
                <span>
                  Lucro: <span className="font-medium text-foreground/80">{formatBRL(lucroHoje)}</span>
                </span>
                <span>
                  Despesas: <span className="font-medium text-foreground/80">{formatBRL(despesaHoje)}</span>
                </span>
              </>
            ) : (
              <span>lucro e despesas ocultos</span>
            )}
          </div>

          <div className="dash-hero-dots text-sm">
            <span className="dash-hero-dot text-[var(--success)]">
              <i />
              <span className="font-semibold tabular-nums text-foreground">{custoVisivel ? formatBRL(totalHoje) : "••••"}</span>
              <span className="text-muted-foreground">vendido hoje</span>
            </span>
            <span className="dash-hero-dot text-[var(--people)]">
              <i />
              <span className="font-semibold tabular-nums text-foreground">{clientesNovosHoje}</span>
              <span className="text-muted-foreground">
                {clientesNovosHoje === 1 ? "cliente novo" : "clientes novos"}
              </span>
            </span>
          </div>

          <nav className="dash-hero-actions" aria-label="Ações rápidas">
            {acoesRapidas.map((acao) => (
              <Link key={acao.label} to={acao.href} className="group">
                <acao.icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{acao.label}</span>
                <ArrowUpRight className="h-3 w-3 shrink-0 opacity-45 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            ))}
          </nav>
        </section>

        <aside className="dash-side">
          {metaMensal > 0 && (
            <div className="dash-orb lg-glass">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Target className="h-3.5 w-3.5" /> Meta do mês
                </p>
                <span className={`text-xs font-semibold ${metaBatida ? "text-emerald-500" : "text-muted-foreground"}`}>
                  {metaBatida ? "batida 🎉" : `${percentualMeta}%`}
                </span>
              </div>
              <p className="mt-2 font-display text-2xl font-bold tabular-nums">{formatBRL(totalMes)}</p>
              <div className="dash-rail-bar mt-3">
                <span style={{ width: `${percentualMeta}%` }} />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                {metaBatida
                  ? `meta de ${formatBRL(metaMensal)} alcançada`
                  : `faltam ${formatBRL(faltaMeta)} · ${diasRestantesMes === 1 ? "1 dia restante" : `${diasRestantesMes} dias restantes`}`}
              </p>
            </div>
          )}

          {/* Precisa de atenção — integrado à composição, não um card
              genérico com título e borda igual aos outros. */}
          <div className="dash-attention lg-solid">
            <p className="dash-attention-title">Precisa de atenção</p>
            {tudoTranquilo ? (
              <div className="mt-3 flex items-center gap-2.5 text-sm text-muted-foreground">
                <PartyPopper className="h-4 w-4 shrink-0" />
                Tudo tranquilo por aqui hoje.
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-border/60">
                {atencaoItens.map((item, i) => (
                  <li
                    key={item.id}
                    className="animate-in fade-in-0 slide-in-from-bottom-1"
                    style={{ animationDelay: `${i * 60}ms`, animationDuration: "400ms" }}
                  >
                    <Link to={item.href} className="dash-attention-row group flex items-center gap-3 py-2.5">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.tone}`}>
                        <item.icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{item.titulo}</span>
                        <span className="block truncate text-xs text-muted-foreground">{item.detalhe}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* trilha de indicadores — tamanhos e pesos diferentes, cada um
          flutuando com a própria superfície de vidro, não uma grade 4x igual */}
      <div className="dash-rail animate-in fade-in-0 slide-in-from-bottom-2 duration-500" style={{ animationDelay: "90ms" }}>
        <div className="dash-rail-item dash-rail-item--lg lg-glass">
          <p className="text-xs font-medium text-muted-foreground">Vendas do mês</p>
          <div className="mt-1 flex items-center gap-2">
            <p className="font-display text-2xl font-bold tabular-nums">{formatBRL(totalMes)}</p>
            <DeltaChip percentual={variacaoMes} />
          </div>
        </div>

        <div className="dash-rail-item lg-glass">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Boxes className="h-3.5 w-3.5" /> Estoque
          </p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums">{totalEstoque} itens</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {produtosZerados.length === 0 && produtosBaixos.length === 0
              ? "sem alertas"
              : `${produtosZerados.length} zerados · ${produtosBaixos.length} baixos`}
          </p>
        </div>

        <Link to="/assistencia" className="dash-rail-item dash-bancada lg-glass group">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Wrench className="h-3.5 w-3.5" /> Bancada
            <ArrowUpRight className="ml-auto h-3.5 w-3.5 opacity-40 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums">
            {osAbertas} {osAbertas === 1 ? "aparelho" : "aparelhos"}
          </p>
          <div className="dash-bancada-barra" aria-hidden="true">
            {totalBancada === 0 ? (
              <span style={{ flex: 1, background: "var(--muted)" }} />
            ) : (
              etapasBancada.filter((e) => e.qtd > 0).map((e) => (
                <span key={e.status} style={{ flex: e.qtd, background: e.cor }} />
              ))
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            {etapasBancada.map((e) => (
              <span key={e.status} className="inline-flex items-center gap-1">
                <i className="h-1.5 w-1.5 rounded-full" style={{ background: e.cor }} />
                {e.curto} <b className="font-semibold text-foreground tabular-nums">{e.qtd}</b>
              </span>
            ))}
          </div>
        </Link>
      </div>

      {/* histórico e atividade recente — uma única superfície de vidro,
          dividida por um fio de luz em vez de dois cards separados */}
      <div className="dash-insights lg-glass animate-in fade-in-0 slide-in-from-bottom-2 duration-500" style={{ animationDelay: "140ms" }}>
        <div className="dash-insights-chart">
          <SalesChart data={dadosGrafico} />
        </div>
        <div className="dash-insights-divider" />
        <div className="dash-insights-activity">
          <p className="dash-insights-activity-title">
            <Sparkles className="h-4 w-4 text-[var(--signal)]" />
            Atividade recente
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Últimas vendas registradas</p>
          {ultimasVendas.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">Nenhuma venda registrada ainda.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border/60">
              {ultimasVendas.map((v) => (
                <li key={v.id} className="dash-activity-row flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0 truncate text-muted-foreground">
                    <span className="text-foreground">{v.clienteNome}</span>{" "}
                    <span className="text-xs">· {new Date(v.data).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatBRL(v.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
