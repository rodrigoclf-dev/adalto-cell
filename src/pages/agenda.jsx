import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Wallet, ChevronDown, Trash2, ArrowUpRight, ArrowDownRight, Wrench } from "lucide-react"
import { DespesaFormDialog } from "@/components/despesa-form-dialog"
import { carregarVendasCompletas, excluirVendaCompleta } from "@/lib/vendas"
import { supabase } from "@/lib/supabase"
import { useCustoVisibility } from "@/contexts/custo-visibility"
import { useEmpresa } from "@/contexts/empresa-context"

export const despesasIniciais = []

function despesaParaFront(row) {
  return {
    id: row.id,
    descricao: row.descricao,
    valor: Number(row.valor),
    categoria: row.categoria,
    data: row.criado_em,
  }
}

// compras vira "saída" na Agenda: dinheiro que realmente saiu do caixa no
// dia da compra (reposição de estoque, despesas avulsas registradas como
// compra, etc). Diferente do "custo do produto vendido", que só contava o
// custo quando o item era vendido - e não no dia em que o dinheiro saiu de
// fato, que é a conta que interessa pro caixa do dia a dia.
function compraParaFront(row) {
  return {
    id: row.id,
    produtoNome: row.produto_nome,
    fornecedor: row.fornecedor,
    valor: Number(row.total),
    data: row.criado_em,
  }
}

// IMPORTANTE: usa data LOCAL (não toISOString), senão qualquer venda/despesa
// feita depois das 21h (fuso -3) cai no dia seguinte em UTC e aparece com a
// data errada na Agenda. Mesmo critério já usado em Vendas.jsx (chaveDia).
function chaveDoDia(iso) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function formatarDia(chave) {
  const [ano, mes, dia] = chave.split("-")
  return `${dia}/${mes}/${ano}`
}

export function formatarMoeda(valor) {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// Detecta se a venda veio de um conserto da Assistência (item avulso sem
// produto de estoque, nomeado "Conserto - ..." pelo assistencia.jsx).
function ehVendaDeConserto(venda) {
  return venda.itens?.some((item) => !item.produtoId && item.nome?.startsWith("Conserto"))
}
function ehVendaDeServico(venda) {
  return venda.itens?.length > 0 && venda.itens.every((item) => !item.produtoId && item.nome?.startsWith("Mão de obra"))
}

// Lucro real de uma venda: preço - custo de cada item, somado. Mesma conta
// que a página Vendas já usa (lucroDaVenda). Repetida aqui pra Agenda não
// depender de importar de Vendas.jsx.
function margemDaVenda(venda) {
  return (venda.itens ?? []).reduce(
    (acc, item) => acc + (item.preco - (item.custoUnitario ?? 0)) * item.quantidade,
    0
  )
}

function TendenciaLucro({ dias }) {
  const pontos = dias.slice(0, 14).reverse()
  if (pontos.length < 2) return null

  const largura = 100
  const altura = 32
  const valores = pontos.map((d) => d.saldo)
  const min = Math.min(...valores, 0)
  const max = Math.max(...valores, 0)
  const range = max - min || 1

  const coords = pontos.map((d, i) => {
    const x = (i / (pontos.length - 1)) * largura
    const y = altura - ((d.saldo - min) / range) * altura
    return `${x},${y}`
  })

  const zeroY = altura - ((0 - min) / range) * altura

  return (
    <svg viewBox={`0 0 ${largura} ${altura}`} className="w-full h-8" preserveAspectRatio="none">
      <line x1="0" y1={zeroY} x2={largura} y2={zeroY} stroke="currentColor" className="text-border" strokeWidth="0.5" strokeDasharray="2,2" />
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke="#a78bfa"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ filter: "drop-shadow(0 0 3px #a78bfa80)" }}
      />
    </svg>
  )
}

function BarraDivergente({ entrou, saiu, maxValor }) {
  const pctEntrou = maxValor > 0 ? Math.min(100, (entrou / maxValor) * 100) : 0
  const pctSaiu = maxValor > 0 ? Math.min(100, (saiu / maxValor) * 100) : 0

  return (
    <div className="relative h-2 w-full flex items-center">
      <div className="absolute left-1/2 top-[-3px] bottom-[-3px] w-px bg-border" />
      <div className="w-1/2 flex justify-end pr-px">
        <div
          className="h-2 rounded-l-full bg-red-500/80"
          style={{ width: `${pctSaiu}%`, boxShadow: pctSaiu > 0 ? "0 0 6px -1px #ef4444" : "none" }}
        />
      </div>
      <div className="w-1/2 flex justify-start pl-px">
        <div
          className="h-2 rounded-r-full bg-emerald-500/80"
          style={{ width: `${pctEntrou}%`, boxShadow: pctEntrou > 0 ? "0 0 6px -1px #10b981" : "none" }}
        />
      </div>
    </div>
  )
}

function LedgerDayRow({ dia, maxValor, onDeleteDespesa, onDeleteVenda }) {
  const [expandido, setExpandido] = useState(false)
  const [despesaParaExcluir, setDespesaParaExcluir] = useState(null)
  const [vendaParaExcluir, setVendaParaExcluir] = useState(null)
  const { custoVisivel } = useCustoVisibility()
  const lucroPositivo = dia.saldo >= 0
  const lucroDoDiaPositivo = dia.lucro >= 0

  return (
    <>
      <div className="border-b border-border last:border-b-0">
        <div
          className="grid grid-cols-[40px_1fr_68px_68px_14px] sm:grid-cols-[80px_1fr_90px_90px_24px] items-center gap-1.5 sm:gap-3 py-3 px-2 sm:px-4 cursor-pointer hover:bg-muted/30 transition-colors"
          onClick={() => setExpandido((v) => !v)}
        >
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold font-mono leading-tight truncate">{formatarDia(dia.chave).slice(0, 5)}<span className="hidden sm:inline">{formatarDia(dia.chave).slice(5)}</span></p>
            <p className="text-[10px] sm:text-[11px] text-muted-foreground truncate">{dia.vendas.length + dia.despesas.length} lanç.</p>
          </div>

          <BarraDivergente entrou={dia.entrou} saiu={dia.saiu} maxValor={maxValor} />

          <p className={`text-[11px] sm:text-sm font-mono tabular-nums text-right truncate ${lucroDoDiaPositivo ? "text-violet-400" : "text-red-400"}`}>
            {custoVisivel ? `${lucroDoDiaPositivo ? "+" : ""}${formatarMoeda(dia.lucro)}` : "••••"}
          </p>

          <p className={`text-[11px] sm:text-sm font-mono tabular-nums font-semibold text-right truncate ${lucroPositivo ? "text-emerald-400" : "text-red-400"}`}>
            {lucroPositivo ? "+" : ""}{formatarMoeda(dia.saldo)}
          </p>

          <ChevronDown
            className={`h-4 w-4 text-muted-foreground transition-transform justify-self-end ${expandido ? "rotate-180" : ""}`}
          />
        </div>

        {expandido && (
          <div className="px-3 sm:px-4 pb-4 sm:pl-[92px] space-y-3">
            {dia.vendas.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-emerald-400 uppercase tracking-wide flex items-center gap-1">
                  <ArrowUpRight className="h-3 w-3" /> Entradas
                </p>
                {dia.vendas.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-2 text-sm font-mono">
                    <span className="min-w-0 truncate text-muted-foreground font-sans flex items-center gap-1">
                      {(ehVendaDeConserto(v) || ehVendaDeServico(v)) && <Wrench className="h-3 w-3 text-violet-400 shrink-0" />}
                      {ehVendaDeConserto(v) ? "Conserto" : ehVendaDeServico(v) ? "Mão de obra" : "Venda"} · {v.clienteNome}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-emerald-400 tabular-nums">R$ {formatarMoeda(v.total)}</span>
                      {onDeleteVenda && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                          onClick={(e) => {
                            e.stopPropagation()
                            setVendaParaExcluir(v)
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {dia.despesas.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-red-400 uppercase tracking-wide flex items-center gap-1">
                  <ArrowDownRight className="h-3 w-3" /> Saídas
                </p>
                {dia.despesas.map((d) => (
                  <div key={d.id} className="flex items-center justify-between text-sm font-mono">
                    <span className="text-muted-foreground font-sans">
                      {d.descricao} <span className="opacity-60">· {d.categoria}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-red-400 tabular-nums">
                        {d.isCusto && !custoVisivel ? "••••" : `R$ ${formatarMoeda(d.valor)}`}
                      </span>
                      {!d.isCusto && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDespesaParaExcluir(d)
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {dia.vendas.length === 0 && dia.despesas.length === 0 && (
              <p className="text-sm text-muted-foreground">Nenhum lançamento nesse dia.</p>
            )}
          </div>
        )}
      </div>

      <AlertDialog open={!!despesaParaExcluir} onOpenChange={(v) => !v && setDespesaParaExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir saída?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que quer excluir "{despesaParaExcluir?.descricao}"? Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600 text-white"
              onClick={() => {
                onDeleteDespesa(despesaParaExcluir.id)
                setDespesaParaExcluir(null)
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!vendaParaExcluir} onOpenChange={(v) => !v && setVendaParaExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir venda?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que quer excluir a venda de "{vendaParaExcluir?.clienteNome}"? O estoque dos produtos
              vendidos volta e o valor sai do total gasto do cliente. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600 text-white"
              onClick={() => {
                onDeleteVenda(vendaParaExcluir.id)
                setVendaParaExcluir(null)
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

// "Entrou"/"saiu" continuam sendo o fluxo de caixa puro (pra mostrar na
// barrinha visual e pro saldo de caixa). Já o "lucro" agora é a margem real:
// soma de (preço - custo) de cada item vendido no dia, menos despesas reais
// do dia (as que não são compra de estoque, porque o custo do produto já é
// descontado na margem da venda - contar a compra de novo seria descontar
// o mesmo custo duas vezes).
export function agruparPorDia(vendas, despesas, compras = []) {
  const diasMap = {}

  for (const v of vendas) {
    const chave = chaveDoDia(v.data)
    if (!diasMap[chave]) diasMap[chave] = { chave, vendas: [], despesas: [], entrou: 0, saiu: 0, margem: 0 }
    diasMap[chave].vendas.push(v)
    diasMap[chave].entrou += v.total
    diasMap[chave].margem += margemDaVenda(v)
  }

  for (const c of compras) {
    const chave = chaveDoDia(c.data)
    if (!diasMap[chave]) diasMap[chave] = { chave, vendas: [], despesas: [], entrou: 0, saiu: 0, margem: 0 }
    diasMap[chave].despesas.push({
      id: `compra-${c.id}`,
      descricao: `Compra · ${c.produtoNome}`,
      categoria: `Fornecedor: ${c.fornecedor}`,
      valor: c.valor,
      isCusto: true, // não dá pra excluir por aqui (excluir na aba Compras, que também desfaz o estoque)
    })
    diasMap[chave].saiu += c.valor
    // não desconta da margem: o custo do produto comprado só entra na conta
    // do lucro quando ele é vendido (via margemDaVenda), não na hora da compra
  }

  for (const d of despesas) {
    const chave = chaveDoDia(d.data)
    if (!diasMap[chave]) diasMap[chave] = { chave, vendas: [], despesas: [], entrou: 0, saiu: 0, margem: 0 }
    diasMap[chave].despesas.push(d)
    diasMap[chave].saiu += d.valor
    diasMap[chave].margem -= d.valor
  }

  return Object.values(diasMap)
    .map((d) => ({ ...d, saldo: d.entrou - d.saiu, lucro: d.margem }))
    .sort((a, b) => (a.chave < b.chave ? 1 : -1))
}

// clientes/setClientes/produtos/setProdutos/setVendas são opcionais: só são
// necessários se você quiser habilitar o botão de excluir venda por aqui.
// Se não forem passados, o botão de excluir venda simplesmente não aparece.
export function Agenda({ vendas, setVendas, despesas, setDespesas, clientes, setClientes, produtos, setProdutos }) {
  const { empresaId } = useEmpresa()
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [comprasAgenda, setComprasAgenda] = useState([])
  const { custoVisivel } = useCustoVisibility()

  useEffect(() => {
    carregarTudo()
  }, [])

  async function carregarTudo() {
    setCarregando(true)

    // As vendas vêm SEMPRE do banco (antes vinham da memória do site e ficavam velhas/vazias:
    // venda de mão de obra, de conserto ou feita em outra tela não aparecia aqui).
    const [despesasRes, comprasRes, vendasRes] = await Promise.all([
      supabase.from("despesas").select("*").eq("tipo", "despesa").order("criado_em", { ascending: false }),
      supabase
        .from("compras")
        .select("id, produto_nome, fornecedor, total, criado_em")
        .order("criado_em", { ascending: false }),
      carregarVendasCompletas(),
    ])

    if (despesasRes.error || comprasRes.error) {
      setErro(despesasRes.error?.message ?? comprasRes.error?.message)
      setCarregando(false)
      return
    }

    setDespesas(despesasRes.data.map(despesaParaFront))
    if (vendasRes.data && setVendas) setVendas(vendasRes.data)
    setComprasAgenda(comprasRes.data.map(compraParaFront))
    setErro(null)
    setCarregando(false)
  }

  async function handleAddDespesa(novaDespesa) {
    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return
    }
    const { data, error } = await supabase
      .from("despesas")
      .insert({
        descricao: novaDespesa.descricao,
        valor: novaDespesa.valor,
        categoria: novaDespesa.categoria,
        empresa_id: empresaId,
      })
      .select()
      .single()

    if (error) {
      alert("Erro ao registrar saída: " + error.message)
      return
    }
    setDespesas((prev) => [despesaParaFront(data), ...prev])
  }

  async function handleDeleteDespesa(id) {
    const { error } = await supabase.from("despesas").delete().eq("id", id)
    if (error) {
      alert("Erro ao excluir saída: " + error.message)
      return
    }
    setDespesas((prev) => prev.filter((d) => d.id !== id))
  }

  // Mesma lógica de exclusão de venda usada em Vendas.jsx: devolve estoque
  // dos produtos e desconta do total gasto do cliente.
  const podeExcluirVenda = !!(setVendas && clientes && setClientes && produtos && setProdutos)

  async function handleDeleteVenda(id) {
    const venda = vendas.find((v) => v.id === id)
    if (!venda) return
    // Igual à tela de Vendas: estoque volta (com histórico), a receita sai do Financeiro
    // e o total do cliente diminui. Antes a Agenda deixava a receita "fantasma" no Financeiro.
    const { erro } = await excluirVendaCompleta(venda)
    if (erro) {
      alert(erro)
      return
    }
    for (const item of venda.itens) {
      if (!item.produtoId) continue
      setProdutos?.((prev) => prev.map((p) => (p.id === item.produtoId ? { ...p, estoque: p.estoque + item.quantidade } : p)))
    }
    setClientes?.((prev) => prev.map((c) => (c.id === venda.clienteId ? { ...c, totalCompras: Math.max(0, (c.totalCompras ?? 0) - venda.total) } : c)))
    setVendas((prev) => prev.filter((v) => v.id !== id))
  }

  const dias = agruparPorDia(vendas, despesas, comprasAgenda)
  const maxValor = Math.max(...dias.map((d) => Math.max(d.entrou, d.saiu)), 1)

  const agora = new Date()
  const hojeChave = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`
  const hoje = dias.find((d) => d.chave === hojeChave)
  const entrouHoje = hoje?.entrou ?? 0
  const saiuHoje = hoje?.saiu ?? 0
  const lucroHoje = hoje?.lucro ?? 0
  const saldoTotal = dias.reduce((acc, d) => acc + (d.entrou - d.saiu), 0)
  const lucroTotal = dias.reduce((acc, d) => acc + d.lucro, 0)

  if (carregando) {
    return <p className="text-muted-foreground">Carregando agenda...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar despesas: {erro}</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Agenda</h1>
            <p className="text-sm text-muted-foreground">Livro-caixa dia a dia — vendas, compras e despesas</p>
          </div>
        </div>
        <DespesaFormDialog onAddDespesa={handleAddDespesa} />
      </div>

      <div className="rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-500/10 via-violet-500/5 to-transparent p-4 sm:p-5">
        <div className="flex items-center gap-4 flex-wrap sm:gap-6">
          <div>
            <p className="text-xs text-violet-400 font-medium uppercase tracking-wide">Saldo acumulado</p>
            <p className={`text-2xl font-bold font-mono tabular-nums ${saldoTotal >= 0 ? "dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent" : "text-red-400"}`}>
              {custoVisivel ? `R$ ${formatarMoeda(saldoTotal)}` : "••••"}
            </p>
          </div>

          <div className="border-l border-violet-500/20 pl-4 sm:pl-6">
            <p className="text-xs text-emerald-400 font-medium uppercase tracking-wide">Lucro total</p>
            <p className={`text-2xl font-bold font-mono tabular-nums ${lucroTotal >= 0 ? "dark:bg-gradient-to-r dark:from-emerald-400 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent" : "text-red-400"}`}>
              {custoVisivel ? `R$ ${formatarMoeda(lucroTotal)}` : "••••"}
            </p>
          </div>

          <div className="flex-1 min-w-[160px] max-sm:basis-full sm:max-w-xs">
            <p className="text-[11px] text-muted-foreground mb-1">Tendência do lucro diário</p>
            <TendenciaLucro dias={dias} />
          </div>

          <div className="grid w-full grid-cols-3 gap-2 sm:ml-auto sm:flex sm:w-auto sm:gap-6">
            <div className="sm:text-right">
              <p className="text-xs text-muted-foreground">Entrou hoje</p>
              <p className="whitespace-nowrap text-sm font-semibold font-mono text-emerald-400 sm:text-lg">R$ {formatarMoeda(entrouHoje)}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-muted-foreground">Saiu hoje</p>
              <p className="whitespace-nowrap text-sm font-semibold font-mono text-red-400 sm:text-lg">
                {custoVisivel ? `R$ ${formatarMoeda(saiuHoje)}` : "••••"}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-muted-foreground">Lucro hoje</p>
              <p className={`whitespace-nowrap text-sm font-semibold font-mono sm:text-lg ${lucroHoje >= 0 ? "text-violet-400" : "text-red-400"}`}>
                {custoVisivel ? `R$ ${formatarMoeda(lucroHoje)}` : "••••"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border overflow-hidden">
        <div className="grid grid-cols-[40px_1fr_68px_68px_14px] sm:grid-cols-[80px_1fr_90px_90px_24px] gap-1.5 sm:gap-3 py-2 px-2 sm:px-4 text-[10px] sm:text-[11px] font-medium text-muted-foreground uppercase tracking-wide border-b border-border bg-muted/20">
          <span>Data</span>
          <span className="hidden sm:flex items-center justify-between">
            <span className="text-red-400/70">Saída</span>
            <span className="text-emerald-400/70">Entrada</span>
          </span>
          <span className="sm:hidden">Fluxo</span>
          <span className="text-right">Lucro</span>
          <span className="text-right">Saldo</span>
          <span />
        </div>

        {dias.length === 0 ? (
          <p className="text-center text-muted-foreground py-10">Nenhum lançamento ainda.</p>
        ) : (
          dias.map((dia) => (
            <LedgerDayRow
              key={dia.chave}
              dia={dia}
              maxValor={maxValor}
              onDeleteDespesa={handleDeleteDespesa}
              onDeleteVenda={podeExcluirVenda ? handleDeleteVenda : null}
            />
          ))
        )}
      </div>
    </div>
  )
}