import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Wallet, TrendingUp, Boxes, HandCoins, Package, Wrench, UserPlus, PartyPopper, Target } from "lucide-react"
import { SalesChart } from "@/components/sales-chart"
import { supabase } from "@/lib/supabase"
import { useCustoVisibility } from "@/contexts/custo-visibility"

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]

function chaveDoDia(iso) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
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

export function Dashboard({ setVendas, setProdutos }) {
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const { custoVisivel } = useCustoVisibility()
  const [vendas, setVendasLocal] = useState([])
  const [produtos, setProdutosLocal] = useState([])
  const [compras, setComprasLocal] = useState([])
  const [despesas, setDespesasLocal] = useState([])
  const [clientesMap, setClientesMap] = useState(new Map())
  const [ordensServico, setOrdensServico] = useState([])
  const [clientesCriadoEm, setClientesCriadoEm] = useState([])
  const [nomeLoja, setNomeLoja] = useState("")
  const [estoqueMinimo, setEstoqueMinimo] = useState(5)
  const [metaMensal, setMetaMensal] = useState(0)

  useEffect(() => {
    carregarTudo()
  }, [])

  async function carregarTudo() {
    setCarregando(true)

    const [clientesRes, vendasRes, produtosRes, comprasRes, despesasRes, ordensRes, configRes] = await Promise.all([
      supabase.from("clientes").select("id, nome, criado_em"),
      supabase.from("vendas").select("*, venda_itens(*)"),
      supabase.from("produtos").select("*"),
      supabase.from("compras").select("total, criado_em"),
      supabase.from("despesas").select("valor, criado_em"),
      supabase.from("ordens_servico").select("status"),
      supabase.from("configuracoes").select("nome_loja, estoque_minimo, meta_mensal").eq("id", 1).single(),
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
          itens: [],
          total: Number(row.total),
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

  const hojeChave = chaveDoDia(new Date().toISOString())
  const totalHoje = vendas
    .filter((v) => chaveDoDia(v.data) === hojeChave)
    .reduce((acc, v) => acc + v.total, 0)

  const lucroHoje = vendas
    .filter((v) => chaveDoDia(v.data) === hojeChave)
    .reduce((acc, v) => acc + lucroDaVenda(v), 0)

  // saldo real do dia: lucro das vendas (que já desconta o custo de cada
  // item) menos as despesas operacionais do dia (aluguel, contas etc.).
  // Compras de estoque NÃO entram aqui: o custo do produto comprado só
  // afeta o lucro quando ele é vendido (via lucroDaVenda) — descontar a
  // compra de novo aqui contaria o mesmo custo duas vezes. Essa é a mesma
  // lógica que a página Agenda já usa (agruparPorDia).
  const despesaHoje = despesas
    .filter((d) => chaveDoDia(d.data) === hojeChave)
    .reduce((acc, d) => acc + d.valor, 0)

  const saldoHoje = lucroHoje - despesaHoje

  const agora = new Date()
  const totalMes = vendas
    .filter((v) => {
      const d = new Date(v.data)
      return d.getFullYear() === agora.getFullYear() && d.getMonth() === agora.getMonth()
    })
    .reduce((acc, v) => acc + v.total, 0)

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
    const totalDoDia = vendas
      .filter((v) => chaveDoDia(v.data) === chave)
      .reduce((acc, v) => acc + v.total, 0)
    return { dia: DIAS_SEMANA[d.getDay()], vendas: totalDoDia }
  })

  const ultimasVendas = vendas
    .slice()
    .sort((a, b) => new Date(b.data) - new Date(a.data))
    .slice(0, 5)

  // ---------- resumo do dia ----------
  const produtosAcabando = produtos.filter((p) => p.estoque <= estoqueMinimo).length

  const osAbertas = ordensServico.filter(
    (o) => o.status !== "Entregue" && o.status !== "Cancelado"
  ).length

  const clientesNovosHoje = clientesCriadoEm.filter(
    (c) => c.criado_em && chaveDoDia(c.criado_em) === hojeChave
  ).length

  const primeiroNome = nomeLoja ? nomeLoja.split(" ")[0] : ""

  const resumoItens = [
    {
      id: "produtos",
      valor: produtosAcabando,
      label: produtosAcabando === 1 ? "produto acabando" : "produtos acabando",
      icon: Package,
      cor: "bg-amber-500/10 text-amber-500",
    },
    {
      id: "os",
      valor: osAbertas,
      label: osAbertas === 1 ? "OS aberta" : "OS abertas",
      icon: Wrench,
      cor: "bg-blue-500/10 text-blue-500",
    },
    {
      id: "vendeu",
      valor: custoVisivel ? `R$ ${totalHoje.toLocaleString("pt-BR")}` : "••••",
      label: "vendido hoje",
      icon: Wallet,
      cor: "bg-emerald-500/10 text-emerald-500",
    },
    {
      id: "clientes",
      valor: clientesNovosHoje,
      label: clientesNovosHoje === 1 ? "cliente novo" : "clientes novos",
      icon: UserPlus,
      cor: "bg-violet-500/10 text-violet-500",
    },
  ]

  const tudoTranquilo = produtosAcabando === 0 && osAbertas === 0 && totalHoje === 0 && clientesNovosHoje === 0

  if (carregando) {
    return <p className="text-muted-foreground">Carregando dashboard...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar dashboard: {erro}</p>
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          {saudacao()}
          {primeiroNome ? `, ${primeiroNome}` : ""} 👋
        </h1>

        {tudoTranquilo ? (
          <p className="text-sm text-muted-foreground mt-2 flex items-center gap-1.5">
            <PartyPopper className="h-4 w-4" />
            Tudo tranquilo por aqui hoje.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2 mt-3">
            {resumoItens.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-full border border-border bg-card pl-1.5 pr-3.5 py-1.5"
              >
                <div className={`flex h-6 w-6 items-center justify-center rounded-full ${item.cor}`}>
                  <item.icon className="h-3.5 w-3.5" />
                </div>
                <span className="text-sm">
                  <span className="font-semibold">{item.valor}</span>{" "}
                  <span className="text-muted-foreground">{item.label}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Card className="card-glow border-border shadow-md hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Saldo do dia</CardTitle>
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                saldoHoje >= 0
                  ? "bg-emerald-500/10 text-emerald-500 dark:shadow-[0_0_20px_-2px_rgba(16,185,129,0.45)]"
                  : "bg-red-500/10 text-red-500 dark:shadow-[0_0_20px_-2px_rgba(239,68,68,0.45)]"
              }`}
            >
              <HandCoins className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p
              className={`text-3xl font-bold ${
                !custoVisivel
                  ? "text-muted-foreground"
                  : saldoHoje >= 0
                    ? "dark:bg-gradient-to-r dark:from-emerald-400 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent"
                    : "text-red-500"
              }`}
            >
              {custoVisivel
                ? `R$ ${saldoHoje.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`
                : "••••"}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {custoVisivel
                ? `lucro R$ ${lucroHoje.toLocaleString("pt-BR")} − despesas R$ ${despesaHoje.toLocaleString("pt-BR")}`
                : "lucro e despesas ocultos"}
            </p>
          </CardContent>
        </Card>

        <Card className="card-glow border-border shadow-md hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Hoje</CardTitle>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 dark:shadow-[0_0_20px_-2px_rgba(16,185,129,0.45)]">
              <Wallet className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold dark:bg-gradient-to-r dark:from-emerald-400 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent">
              {custoVisivel ? `R$ ${totalHoje.toLocaleString("pt-BR")}` : "••••"}
            </p>
          </CardContent>
        </Card>

        <Card className="card-glow border-border shadow-md hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Mês</CardTitle>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-500 dark:shadow-[0_0_20px_-2px_rgba(59,130,246,0.45)]">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold dark:bg-gradient-to-r dark:from-blue-400 dark:to-violet-400 dark:bg-clip-text dark:text-transparent">
              R$ {totalMes.toLocaleString("pt-BR")}
            </p>
          </CardContent>
        </Card>

        <Card className="card-glow border-border shadow-md hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Estoque</CardTitle>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500 dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]">
              <Boxes className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent">
              {totalEstoque} itens
            </p>
          </CardContent>
        </Card>
      </div>

      {metaMensal > 0 && (
        <Card className="card-glow border-border shadow-md hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Meta do mês</CardTitle>
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                metaBatida
                  ? "bg-emerald-500/10 text-emerald-500"
                  : "bg-amber-500/10 text-amber-500"
              }`}
            >
              <Target className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between gap-2">
              <p className="text-2xl font-bold">
                R$ {totalMes.toLocaleString("pt-BR")}{" "}
                <span className="text-base font-normal text-muted-foreground">
                  / R$ {metaMensal.toLocaleString("pt-BR")}
                </span>
              </p>
              <span
                className={`text-sm font-semibold ${
                  metaBatida ? "text-emerald-500" : "text-muted-foreground"
                }`}
              >
                {percentualMeta}%
              </span>
            </div>

            <div className="mt-3 h-2.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  metaBatida
                    ? "bg-emerald-500"
                    : "bg-gradient-to-r from-blue-500 to-violet-500"
                }`}
                style={{ width: `${percentualMeta}%` }}
              />
            </div>

            <p className="text-xs text-muted-foreground mt-2">
              {metaBatida
                ? "Meta do mês batida! 🎉"
                : `Faltam R$ ${faltaMeta.toLocaleString("pt-BR")} · ${diasRestantesMes} ${
                    diasRestantesMes === 1 ? "dia restante" : "dias restantes"
                  } no mês`}
            </p>
          </CardContent>
        </Card>
      )}

      <SalesChart data={dadosGrafico} />

      <Card className="card-glow border-border shadow-md hover:shadow-lg transition-shadow">
        <CardHeader>
          <CardTitle>Últimas vendas</CardTitle>
        </CardHeader>
        <CardContent>
          {ultimasVendas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma venda registrada ainda.</p>
          ) : (
            <div className="space-y-3">
              {ultimasVendas.map((v) => (
                <div key={v.id} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {v.clienteNome} ·{" "}
                    {new Date(v.data).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                  </span>
                  <span className="font-semibold">R$ {v.total.toLocaleString("pt-BR")}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}