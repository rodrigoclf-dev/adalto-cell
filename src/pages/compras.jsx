import { useState, useEffect } from "react"
import { useSearchParams } from "react-router-dom"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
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
import { Search, Truck, Package, Wallet, ChevronDown, Trash2, Crown, Receipt } from "lucide-react"
import { PurchaseFormDialog } from "@/components/purchase-form-dialog"
import { DespesaFormDialog } from "@/components/despesa-form-dialog"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { registrarEntrada, registrarSaida } from "@/lib/estoque"
import { criarLancamentoAutomatico, excluirLancamentoPorOrigem } from "@/lib/financeiro"

// O App.jsx importa esse array pra inicializar o useState — fica vazio porque
// os dados de verdade agora vêm do Supabase assim que a página Compras monta.
export const comprasIniciais = []

// ---------- conversões banco <-> front ----------

function calcularStatus(estoqueNum) {
  if (estoqueNum === 0) return "Esgotado"
  if (estoqueNum <= 5) return "Estoque baixo"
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
    status: calcularStatus(row.estoque),
  }
}

function compraParaFront(row) {
  return {
    id: row.id,
    produtoId: row.produto_id,
    produtoNome: row.produto_nome,
    fornecedor: row.fornecedor,
    quantidade: row.quantidade,
    custoUnitario: Number(row.custo_unitario),
    total: Number(row.total),
    data: new Date(row.criado_em).toLocaleDateString("pt-BR"),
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

const CATEGORIA_DESPESA_TEMA = {
  Estoque: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  Contas: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  Retirada: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  Outros: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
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

const TEMAS_FORNECEDOR = [
  {
    avatar: "ring-blue-500/40 bg-blue-500/10 text-blue-400",
    faixa: "border-l-blue-500",
    valor: "text-blue-400",
    banner: {
      borda: "border-blue-500/30",
      fundo: "bg-gradient-to-r from-blue-500/10 via-blue-500/5 to-transparent",
      icone: "bg-blue-500/15 text-blue-400 shadow-[0_0_20px_-2px_rgba(59,130,246,0.5)]",
      label: "text-blue-400",
      gradienteTexto: "dark:bg-gradient-to-r dark:from-blue-400 dark:to-cyan-400 dark:bg-clip-text dark:text-transparent",
    },
  },
  {
    avatar: "ring-violet-500/40 bg-violet-500/10 text-violet-400",
    faixa: "border-l-violet-500",
    valor: "text-violet-400",
    banner: {
      borda: "border-violet-500/30",
      fundo: "bg-gradient-to-r from-violet-500/10 via-violet-500/5 to-transparent",
      icone: "bg-violet-500/15 text-violet-400 shadow-[0_0_20px_-2px_rgba(139,92,246,0.5)]",
      label: "text-violet-400",
      gradienteTexto: "dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent",
    },
  },
  {
    avatar: "ring-emerald-500/40 bg-emerald-500/10 text-emerald-400",
    faixa: "border-l-emerald-500",
    valor: "text-emerald-400",
    banner: {
      borda: "border-emerald-500/30",
      fundo: "bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent",
      icone: "bg-emerald-500/15 text-emerald-400 shadow-[0_0_20px_-2px_rgba(16,185,129,0.5)]",
      label: "text-emerald-400",
      gradienteTexto: "dark:bg-gradient-to-r dark:from-emerald-400 dark:to-teal-400 dark:bg-clip-text dark:text-transparent",
    },
  },
  {
    avatar: "ring-rose-500/40 bg-rose-500/10 text-rose-400",
    faixa: "border-l-rose-500",
    valor: "text-rose-400",
    banner: {
      borda: "border-rose-500/30",
      fundo: "bg-gradient-to-r from-rose-500/10 via-rose-500/5 to-transparent",
      icone: "bg-rose-500/15 text-rose-400 shadow-[0_0_20px_-2px_rgba(244,63,94,0.5)]",
      label: "text-rose-400",
      gradienteTexto: "dark:bg-gradient-to-r dark:from-rose-400 dark:to-pink-400 dark:bg-clip-text dark:text-transparent",
    },
  },
  {
    avatar: "ring-cyan-500/40 bg-cyan-500/10 text-cyan-400",
    faixa: "border-l-cyan-500",
    valor: "text-cyan-400",
    banner: {
      borda: "border-cyan-500/30",
      fundo: "bg-gradient-to-r from-cyan-500/10 via-cyan-500/5 to-transparent",
      icone: "bg-cyan-500/15 text-cyan-400 shadow-[0_0_20px_-2px_rgba(6,182,212,0.5)]",
      label: "text-cyan-400",
      gradienteTexto: "dark:bg-gradient-to-r dark:from-cyan-400 dark:to-blue-400 dark:bg-clip-text dark:text-transparent",
    },
  },
  {
    avatar: "ring-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-400",
    faixa: "border-l-fuchsia-500",
    valor: "text-fuchsia-400",
    banner: {
      borda: "border-fuchsia-500/30",
      fundo: "bg-gradient-to-r from-fuchsia-500/10 via-fuchsia-500/5 to-transparent",
      icone: "bg-fuchsia-500/15 text-fuchsia-400 shadow-[0_0_20px_-2px_rgba(217,70,239,0.5)]",
      label: "text-fuchsia-400",
      gradienteTexto: "dark:bg-gradient-to-r dark:from-fuchsia-400 dark:to-pink-400 dark:bg-clip-text dark:text-transparent",
    },
  },
  {
    avatar: "ring-indigo-500/40 bg-indigo-500/10 text-indigo-400",
    faixa: "border-l-indigo-500",
    valor: "text-indigo-400",
    banner: {
      borda: "border-indigo-500/30",
      fundo: "bg-gradient-to-r from-indigo-500/10 via-indigo-500/5 to-transparent",
      icone: "bg-indigo-500/15 text-indigo-400 shadow-[0_0_20px_-2px_rgba(99,102,241,0.5)]",
      label: "text-indigo-400",
      gradienteTexto: "dark:bg-gradient-to-r dark:from-indigo-400 dark:to-violet-400 dark:bg-clip-text dark:text-transparent",
    },
  },
  {
    avatar: "ring-pink-500/40 bg-pink-500/10 text-pink-400",
    faixa: "border-l-pink-500",
    valor: "text-pink-400",
    banner: {
      borda: "border-pink-500/30",
      fundo: "bg-gradient-to-r from-pink-500/10 via-pink-500/5 to-transparent",
      icone: "bg-pink-500/15 text-pink-400 shadow-[0_0_20px_-2px_rgba(236,72,153,0.5)]",
      label: "text-pink-400",
      gradienteTexto: "dark:bg-gradient-to-r dark:from-pink-400 dark:to-rose-400 dark:bg-clip-text dark:text-transparent",
    },
  },
]

function temaFornecedor(nome) {
  let hash = 0
  for (const ch of nome) hash = (hash + ch.charCodeAt(0)) % TEMAS_FORNECEDOR.length
  return TEMAS_FORNECEDOR[hash]
}

function formatarData(dataBR) {
  return dataBR
}

function CompraItem({ compra, onDelete, tema }) {
  return (
    <div className="border-t border-dashed border-border first:border-t-0 py-2.5 flex items-center justify-between gap-3 group">
      <div className="min-w-0">
        <p className="text-sm font-medium truncate">{compra.produtoNome}</p>
        <p className="text-xs text-muted-foreground font-mono">
          {formatarData(compra.data)} · {compra.quantidade} un. × R$ {compra.custoUnitario.toLocaleString("pt-BR")}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className={`font-mono tabular-nums font-semibold ${tema.valor}`}>
          R$ {compra.total.toLocaleString("pt-BR")}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={(e) => {
            e.stopPropagation()
            onDelete(compra)
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}

function DespesaItem({ despesa, onDelete }) {
  const tema = CATEGORIA_DESPESA_TEMA[despesa.categoria] ?? CATEGORIA_DESPESA_TEMA.Outros
  return (
    <div className="border-t border-dashed border-border first:border-t-0 py-2.5 flex items-center justify-between gap-3 group">
      <div className="min-w-0 flex items-center gap-3">
        <Badge className={`shrink-0 border ${tema}`}>{despesa.categoria}</Badge>
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{despesa.descricao}</p>
          <p className="text-xs text-muted-foreground font-mono">
            {new Date(despesa.data).toLocaleDateString("pt-BR")}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="font-mono tabular-nums font-semibold text-red-400">
          R$ {despesa.valor.toLocaleString("pt-BR")}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={(e) => {
            e.stopPropagation()
            onDelete(despesa)
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}

function FornecedorRow({ fornecedor, itens, badge, onDelete }) {
  const [aberto, setAberto] = useState(false)
  const total = itens.reduce((acc, c) => acc + c.total, 0)
  const ultimaCompra = itens[0]?.data
  const tema = temaFornecedor(fornecedor)

  return (
    <div className="border-b border-border last:border-b-0">
      <div
        className={`flex items-center gap-3 py-4 pl-3 cursor-pointer sm:gap-4 hover:bg-muted/30 -mx-2 px-2 rounded-lg border-l-4 ${tema.faixa} transition-colors`}
        onClick={() => setAberto((v) => !v)}
      >
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-2 font-bold text-sm ${tema.avatar}`}>
          {iniciais(fornecedor)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="font-semibold truncate">{fornecedor}</p>
            {badge}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {itens.length} compra{itens.length > 1 ? "s" : ""} · última em {ultimaCompra}
          </p>
        </div>

        <div className="text-right shrink-0">
          <p className="hidden text-xs text-muted-foreground sm:block">Total comprado</p>
          <p className={`font-mono tabular-nums font-bold sm:text-lg ${tema.valor}`}>R$ {total.toLocaleString("pt-BR")}</p>
        </div>

        <ChevronDown className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${aberto ? "rotate-180" : ""}`} />
      </div>

      {aberto && (
        <div className="pl-2 pr-2 pb-3 sm:pl-[60px]">
          {itens.map((compra) => (
            <CompraItem key={compra.id} compra={compra} onDelete={onDelete} tema={tema} />
          ))}
        </div>
      )}
    </div>
  )
}

export function Compras({ produtos, setProdutos, compras, setCompras, despesas, setDespesas }) {
  const { empresaId } = useEmpresa()
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [compraParaExcluir, setCompraParaExcluir] = useState(null)
  const [despesaParaExcluir, setDespesaParaExcluir] = useState(null)
  const [searchParams] = useSearchParams()

  useEffect(() => {
    carregarTudo()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  // Preenche a busca quando se chega aqui a partir de um resultado da
  // busca global do topbar (/compras?q=...).
  useEffect(() => {
    const q = searchParams.get("q")
    if (q) setBusca(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function carregarTudo() {
    setCarregando(true)

    const [produtosRes, comprasRes, despesasRes] = await Promise.all([
      supabase.from("produtos").select("*"),
      supabase.from("compras").select("*").order("criado_em", { ascending: false }),
      supabase.from("despesas").select("*").eq("tipo", "despesa").order("criado_em", { ascending: false }),
    ])

    if (produtosRes.error || comprasRes.error || despesasRes.error) {
      setErro(produtosRes.error?.message ?? comprasRes.error?.message ?? despesasRes.error?.message)
      setCarregando(false)
      return
    }

    setProdutos(produtosRes.data.map(produtoParaFront))
    setCompras(comprasRes.data.map(compraParaFront))
    setDespesas(despesasRes.data.map(despesaParaFront))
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
      alert("Erro ao registrar despesa: " + error.message)
      return
    }

    setDespesas((prev) => [despesaParaFront(data), ...prev])
  }

  async function handleDeleteDespesa(id) {
    const { error } = await supabase.from("despesas").delete().eq("id", id)
    if (error) {
      alert("Erro ao excluir despesa: " + error.message)
      return
    }

    setDespesas((prev) => prev.filter((d) => d.id !== id))
  }

  async function handleAddCompra(novaCompra) {
    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return
    }

    let produtoIdReal = novaCompra.produtoId
    let produtoNomeReal = novaCompra.produtoNome

    // se for produto novo, cria ele primeiro no banco pra ter um id de verdade
    // (estoque começa em 0; a entrada real é registrada via RPC depois que a compra existir)
    if (novaCompra.produtoNovo) {
      const { nome, categoria, preco } = novaCompra.produtoNovo

      const { data: produtoCriado, error: erroProduto } = await supabase
        .from("produtos")
        .insert({
          nome,
          categoria,
          modelo: null,
          preco_custo: novaCompra.custoUnitario,
          preco,
          estoque: 0,
          empresa_id: empresaId,
        })
        .select()
        .single()

      if (erroProduto) {
        alert("Erro ao criar produto: " + erroProduto.message)
        return
      }

      produtoIdReal = produtoCriado.id
      produtoNomeReal = produtoCriado.nome
      setProdutos((prev) => [produtoParaFront(produtoCriado), ...prev])
    } else {
      // produto existente: apenas atualiza o custo unitário mais recente aqui;
      // o estoque é somado via RPC depois que a compra for registrada
      const { error: erroUpdate } = await supabase
        .from("produtos")
        .update({ preco_custo: novaCompra.custoUnitario })
        .eq("id", novaCompra.produtoId)

      if (erroUpdate) {
        alert("Erro ao atualizar custo do produto: " + erroUpdate.message)
        return
      }

      setProdutos((prev) =>
        prev.map((p) =>
          p.id === novaCompra.produtoId ? { ...p, precoCusto: novaCompra.custoUnitario } : p
        )
      )
    }

    // registra a compra apontando pro produto (novo ou existente)
    const { data: compraCriada, error: erroCompra } = await supabase
      .from("compras")
      .insert({
        produto_id: produtoIdReal,
        produto_nome: produtoNomeReal,
        fornecedor: novaCompra.fornecedor,
        fornecedor_id: novaCompra.fornecedorId ?? null,
        quantidade: novaCompra.quantidade,
        custo_unitario: novaCompra.custoUnitario,
        total: novaCompra.total,
        criado_em: novaCompra.criadoEm,
        empresa_id: empresaId,
      })
      .select()
      .single()

    if (erroCompra) {
      alert("Erro ao registrar compra: " + erroCompra.message)
      return
    }

    // gera automaticamente a despesa/conta a pagar no Financeiro
    // (fica Pendente — o dono marca como paga quando efetivamente pagar
    // o fornecedor). Não bloqueia a compra se falhar.
    const { error: erroFinanceiro } = await criarLancamentoAutomatico({
      empresaId,
      tipo: "despesa",
      descricao: `Compra: ${novaCompra.quantidade}x ${produtoNomeReal} — ${novaCompra.fornecedor}`,
      valor: Number(novaCompra.total),
      categoria: "Estoque",
      status: "Pendente",
      origemTipo: "compra",
      origemId: compraCriada.id,
    })
    if (erroFinanceiro) {
      console.error("Erro ao gerar despesa no financeiro:", erroFinanceiro)
    }

    // entrada automática de estoque via RPC (evita duplicidade pelo id da compra)
    const { error: erroEstoque } = await registrarEntrada({
      produtoId: produtoIdReal,
      quantidade: novaCompra.quantidade,
      origemTipo: "compra",
      origemId: String(compraCriada.id),
      observacao: `Compra de ${novaCompra.fornecedor}`,
    })

    if (erroEstoque) {
      console.error("Erro ao movimentar estoque da compra:", erroEstoque)
      alert(`Compra registrada, mas o estoque não pôde ser atualizado: ${erroEstoque}`)
    } else {
      setProdutos((prev) =>
        prev.map((p) =>
          p.id === produtoIdReal
            ? { ...p, estoque: p.estoque + novaCompra.quantidade, status: calcularStatus(p.estoque + novaCompra.quantidade) }
            : p
        )
      )
    }

    setCompras((prev) => [compraParaFront(compraCriada), ...prev])
  }

  async function handleDeleteCompra(compra) {
    const { error } = await supabase.from("compras").delete().eq("id", compra.id)
    if (error) {
      alert("Erro ao excluir compra: " + error.message)
      return
    }

    // remove a despesa gerada automaticamente pra essa compra, se existir
    const { error: erroFinanceiro } = await excluirLancamentoPorOrigem("compra", compra.id)
    if (erroFinanceiro) {
      console.error("Erro ao remover despesa da compra excluída:", erroFinanceiro)
    }

    // desfaz a reposição de estoque via RPC (bloqueia estoque negativo e evita duplicidade)
    const { error: erroEstoque } = await registrarSaida({
      produtoId: compra.produtoId,
      quantidade: compra.quantidade,
      origemTipo: "ajuste",
      origemId: `estorno-compra:${compra.id}`,
      observacao: `Estorno da compra #${compra.id} (exclusão)`,
    })

    if (erroEstoque) {
      console.error("Erro ao estornar estoque da compra excluída:", erroEstoque)
      alert(`Compra excluída, mas o estoque não pôde ser ajustado: ${erroEstoque}`)
    } else {
      setProdutos((prev) =>
        prev.map((p) =>
          p.id === compra.produtoId
            ? { ...p, estoque: Math.max(0, p.estoque - compra.quantidade), status: calcularStatus(Math.max(0, p.estoque - compra.quantidade)) }
            : p
        )
      )
    }

    setCompras((prev) => prev.filter((c) => c.id !== compra.id))
  }

  const comprasFiltradas = compras.filter(
    (c) =>
      c.produtoNome.toLowerCase().includes(busca.toLowerCase()) ||
      c.fornecedor.toLowerCase().includes(busca.toLowerCase())
  )

  const totalGasto = compras.reduce((acc, c) => acc + c.total, 0)
  const totalItens = compras.reduce((acc, c) => acc + c.quantidade, 0)
  const totalDespesas = despesas.reduce((acc, d) => acc + d.valor, 0)

  const porFornecedor = {}
  for (const c of comprasFiltradas) {
    if (!porFornecedor[c.fornecedor]) porFornecedor[c.fornecedor] = []
    porFornecedor[c.fornecedor].push(c)
  }
  const fornecedoresOrdenados = Object.keys(porFornecedor).sort(
    (a, b) =>
      porFornecedor[b].reduce((acc, c) => acc + c.total, 0) -
      porFornecedor[a].reduce((acc, c) => acc + c.total, 0)
  )

  const fornecedorPrincipal = fornecedoresOrdenados[0]
  const totalFornecedorPrincipal = fornecedorPrincipal
    ? porFornecedor[fornecedorPrincipal].reduce((acc, c) => acc + c.total, 0)
    : 0
  const temaPrincipal = fornecedorPrincipal ? temaFornecedor(fornecedorPrincipal) : null

  if (carregando) {
    return <p className="text-muted-foreground">Carregando compras...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar compras: {erro}</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="lg-eyebrow">Fornecedores</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Compras</h1>
          <p className="text-sm text-muted-foreground">Gerencie a reposição de estoque e seus fornecedores</p>
        </div>
        <PurchaseFormDialog produtos={produtos} onAddCompra={handleAddCompra} />
      </div>

      {fornecedorPrincipal && (
        <div className={`relative overflow-hidden rounded-xl border p-5 ${temaPrincipal.banner.borda} ${temaPrincipal.banner.fundo}`}>
          <div className="flex items-center gap-4">
            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${temaPrincipal.banner.icone}`}>
              <Crown className="h-6 w-6" />
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-xs font-medium uppercase tracking-wide ${temaPrincipal.banner.label}`}>Fornecedor principal</p>
              <p className="font-bold text-lg truncate">{fornecedorPrincipal}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-muted-foreground">Total comprado</p>
              <p className={`text-xl font-bold ${temaPrincipal.banner.gradienteTexto}`}>
                R$ {totalFornecedorPrincipal.toLocaleString("pt-BR")}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-6 text-sm text-muted-foreground flex-wrap">
        <span className="flex items-center gap-1.5">
          <Truck className="h-4 w-4" />
          <strong className="text-foreground">{fornecedoresOrdenados.length}</strong> fornecedores
        </span>
        <span className="flex items-center gap-1.5">
          <Wallet className="h-4 w-4" />
          <strong className="text-foreground">R$ {totalGasto.toLocaleString("pt-BR")}</strong> gasto total
        </span>
        <span className="flex items-center gap-1.5">
          <Package className="h-4 w-4" />
          <strong className="text-foreground">{totalItens}</strong> itens repostos
        </span>
      </div>

      <div className="relative w-full max-w-sm">
        <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar produto ou fornecedor..."
          className="pl-8"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <div className="rounded-xl border border-border bg-card px-4">
        {fornecedoresOrdenados.length === 0 ? (
          <p className="text-center text-muted-foreground py-10">Nenhuma compra registrada ainda.</p>
        ) : (
          fornecedoresOrdenados.map((fornecedor, i) => {
            const tema = temaFornecedor(fornecedor)
            return (
              <FornecedorRow
                key={fornecedor}
                fornecedor={fornecedor}
                itens={porFornecedor[fornecedor]}
                onDelete={setCompraParaExcluir}
                badge={
                  i === 0 ? (
                    <Badge className={`${tema.avatar} border-current/20`}>Principal</Badge>
                  ) : porFornecedor[fornecedor].length === 1 ? (
                    <Badge className={`${tema.avatar} border-current/20`}>Novo</Badge>
                  ) : null
                }
              />
            )
          })
        )}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-52">
            <h2 className="font-semibold flex items-center gap-2">
              <Receipt className="h-4 w-4 text-amber-400" />
              Despesas da loja
            </h2>
            <p className="text-xs text-muted-foreground">
              Compras que não viram estoque — carne, cerveja, contas, retiradas...
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {despesas.length > 0 && (
              <span className="text-sm font-mono tabular-nums font-semibold text-red-400">
                R$ {totalDespesas.toLocaleString("pt-BR")}
              </span>
            )}
            <DespesaFormDialog onAddDespesa={handleAddDespesa} />
          </div>
        </div>

        <div className="px-1">
          {despesas.length === 0 ? (
            <p className="text-center text-muted-foreground py-6 text-sm">Nenhuma despesa registrada ainda.</p>
          ) : (
            despesas.map((despesa) => (
              <DespesaItem key={despesa.id} despesa={despesa} onDelete={setDespesaParaExcluir} />
            ))
          )}
        </div>
      </div>

      <AlertDialog open={!!despesaParaExcluir} onOpenChange={(v) => !v && setDespesaParaExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir despesa?</AlertDialogTitle>
            <AlertDialogDescription>
              Isso vai remover "{despesaParaExcluir?.descricao}"
              {despesaParaExcluir && ` (R$ ${despesaParaExcluir.valor.toLocaleString("pt-BR")})`}. Essa ação não
              pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600 text-white"
              onClick={() => {
                handleDeleteDespesa(despesaParaExcluir.id)
                setDespesaParaExcluir(null)
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!compraParaExcluir} onOpenChange={(v) => !v && setCompraParaExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir compra?</AlertDialogTitle>
            <AlertDialogDescription>
              Isso vai remover {compraParaExcluir?.quantidade} un. de "{compraParaExcluir?.produtoNome}" do
              estoque, desfazendo essa reposição. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600 text-white"
              onClick={() => {
                handleDeleteCompra(compraParaExcluir)
                setCompraParaExcluir(null)
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
