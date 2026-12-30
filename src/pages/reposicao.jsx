import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PackageSearch, MessageCircle, Copy, Truck, AlertTriangle } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useCustoVisibility } from "@/contexts/custo-visibility"
import { listarFornecedores } from "@/lib/fornecedores"
import { linkWhatsApp } from "@/lib/whatsapp"

function reais(v) {
  return `R$ ${Number(v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

const COBERTURAS = [15, 30, 60]
const SEM_FORNECEDOR = "sem"

// Necessidade de compra: produtos no estoque mínimo ou abaixo, com quanto
// comprar pra durar o período escolhido (pela média de vendas dos últimos 30 dias).
export function Reposicao() {
  const { empresaId } = useEmpresa()
  const { custoVisivel } = useCustoVisibility()
  const [produtos, setProdutos] = useState([])
  const [fornecedores, setFornecedores] = useState([])
  const [vendidos, setVendidos] = useState(null) // Map produtoId -> qtd (null = sem acesso)
  const [minimoPadrao, setMinimoPadrao] = useState(5)
  const [nomeLoja, setNomeLoja] = useState("")
  const [cobertura, setCobertura] = useState(30)
  const [ajustes, setAjustes] = useState({})
  const [mostrarParados, setMostrarParados] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  async function carregar() {
    if (!empresaId) {
      setCarregando(false)
      return
    }
    setCarregando(true)
    const desde = new Date(Date.now() - 30 * 86400000).toISOString()
    const [prodRes, fornRes, cfgRes, vendRes] = await Promise.all([
      supabase.from("produtos").select("id, nome, categoria, modelo, estoque, estoque_minimo, fornecedor_id, preco_custo"),
      listarFornecedores(),
      supabase.from("configuracoes").select("estoque_minimo, nome_loja").eq("empresa_id", empresaId).maybeSingle(),
      supabase.from("venda_itens").select("produto_id, quantidade, vendas!inner(criado_em)").gte("vendas.criado_em", desde),
    ])
    if (prodRes.error) {
      setErro(prodRes.error.message)
      setCarregando(false)
      return
    }
    setProdutos(prodRes.data ?? [])
    setFornecedores(fornRes.data ?? [])
    setMinimoPadrao(cfgRes.data?.estoque_minimo ?? 5)
    setNomeLoja(cfgRes.data?.nome_loja ?? "")
    if (vendRes.error) {
      setVendidos(null)
    } else {
      const mapa = new Map()
      for (const i of vendRes.data ?? []) {
        if (!i.produto_id) continue
        mapa.set(i.produto_id, (mapa.get(i.produto_id) ?? 0) + Number(i.quantidade))
      }
      setVendidos(mapa)
    }
    setErro(null)
    setCarregando(false)
  }

  const itens = useMemo(() => {
    return produtos
      .map((p) => {
        const minimoProprio = p.estoque_minimo != null
        const minimo = p.estoque_minimo ?? minimoPadrao
        const vendido30 = vendidos?.get(p.id) ?? 0
        const mediaDia = vendido30 / 30
        // Compra o que deve vender no período. Se o produto tem mínimo próprio,
        // garante pelo menos o dobro do mínimo na prateleira.
        const alvo = Math.max(Math.ceil(mediaDia * cobertura), minimoProprio ? minimo * 2 : 0)
        const sugestao = Math.max(0, alvo - Number(p.estoque))
        // "Parado" = não vendeu nada em 30 dias e ninguém definiu um mínimo pra ele.
        const parado = vendidos !== null && vendido30 === 0 && !minimoProprio
        return { ...p, minimo, vendido30, sugestao, parado }
      })
      .filter((p) => Number(p.estoque) <= p.minimo && (mostrarParados || !p.parado))
      .sort((a, b) => a.estoque - b.estoque || b.vendido30 - a.vendido30)
  }, [produtos, vendidos, minimoPadrao, cobertura, mostrarParados])

  const qtdDe = (p) => {
    const v = ajustes[p.id]
    return v === undefined ? p.sugestao : Math.max(0, Number(v) || 0)
  }

  const grupos = useMemo(() => {
    const mapa = new Map()
    for (const p of itens) {
      const chave = p.fornecedor_id ?? SEM_FORNECEDOR
      if (!mapa.has(chave)) mapa.set(chave, [])
      mapa.get(chave).push(p)
    }
    return [...mapa.entries()].sort(([a], [b]) => (a === SEM_FORNECEDOR ? 1 : b === SEM_FORNECEDOR ? -1 : 0))
  }, [itens])

  function textoPedido(lista, fornecedor) {
    const linhas = lista.filter((p) => qtdDe(p) > 0).map((p) => `• ${qtdDe(p)}x ${p.nome}${p.modelo ? " (" + p.modelo + ")" : ""}`)
    return [
      `Olá${fornecedor?.contato ? " " + fornecedor.contato : ""}! Pedido${nomeLoja ? " da " + nomeLoja : ""}:`,
      "",
      ...linhas,
      "",
      "Pode me passar o valor e o prazo? Obrigado!",
    ].join("\n")
  }

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto)
      alert("Lista copiada.")
    } catch {
      alert(texto)
    }
  }

  if (carregando) return <p className="text-muted-foreground">Carregando reposição...</p>
  if (erro) return <p className="text-red-500">Erro ao carregar: {erro}</p>

  const esgotados = itens.filter((p) => Number(p.estoque) === 0).length
  const custoTotal = itens.reduce((s, p) => s + qtdDe(p) * Number(p.preco_custo ?? 0), 0)

  return (
    <div className="lg-canvas space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="lg-eyebrow">Suprimentos</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Reposição</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O que chegou no estoque mínimo e quanto comprar, já separado por fornecedor.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-border bg-card p-1" role="group" aria-label="Comprar pra quantos dias">
          <span className="px-2 text-xs text-muted-foreground">Comprar pra</span>
          {COBERTURAS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setCobertura(d)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${cobertura === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {d} dias
            </button>
          ))}
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="lg-solid rounded-2xl p-4">
          <p className="text-xs font-medium text-muted-foreground">Produtos pra repor</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{itens.length}</p>
        </div>
        <div className="lg-solid rounded-2xl p-4">
          <p className="text-xs font-medium text-muted-foreground">Esgotados</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[var(--destructive)]">{esgotados}</p>
        </div>
        <div className="lg-solid rounded-2xl p-4">
          <p className="text-xs font-medium text-muted-foreground">Custo estimado da compra</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{custoVisivel ? reais(custoTotal) : "••••"}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">pelo último custo de cada produto</p>
        </div>
      </section>

      {vendidos !== null && (
        <label className="-mt-4 flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" className="size-4 accent-[var(--signal)]" checked={mostrarParados} onChange={(e) => setMostrarParados(e.target.checked)} />
          Mostrar também os produtos que não venderam nada em 30 dias
        </label>
      )}

      {vendidos === null && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <AlertTriangle className="h-3.5 w-3.5" />
          Seu cargo não vê as vendas, então a sugestão usa só o estoque mínimo.
        </p>
      )}

      {itens.length === 0 ? (
        <div className="lg-glass rounded-2xl px-6 py-16 text-center">
          <PackageSearch className="mx-auto mb-3 h-6 w-6 text-muted-foreground/55" />
          <p className="font-medium">Nada pra repor agora</p>
          <p className="mt-1 text-sm text-muted-foreground">Nenhum produto está no estoque mínimo. Dá pra mudar o mínimo de cada produto em Produtos.</p>
        </div>
      ) : (
        grupos.map(([chave, lista]) => {
          const fornecedor = chave === SEM_FORNECEDOR ? null : fornecedores.find((f) => f.id === chave)
          const texto = textoPedido(lista, fornecedor)
          const zap = fornecedor?.telefone ? linkWhatsApp(fornecedor.telefone, texto) : null
          const subtotal = lista.reduce((s, p) => s + qtdDe(p) * Number(p.preco_custo ?? 0), 0)
          return (
            <section key={chave} className="lg-glass overflow-hidden rounded-2xl">
              <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Truck className="h-4 w-4 shrink-0 text-[var(--stock)]" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{fornecedor?.nome ?? "Sem fornecedor definido"}</p>
                    <p className="text-xs text-muted-foreground">
                      {lista.length} produto{lista.length === 1 ? "" : "s"}
                      {custoVisivel ? ` · ${reais(subtotal)}` : ""}
                      {fornecedor?.prazoEntregaDias != null ? ` · entrega em ${fornecedor.prazoEntregaDias} dia${fornecedor.prazoEntregaDias === 1 ? "" : "s"}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-xs" onClick={() => copiar(texto)}>
                    <Copy className="h-3.5 w-3.5" />Copiar lista
                  </Button>
                  {zap && (
                    <Button size="sm" className="h-8 gap-1.5 px-2 text-xs" asChild>
                      <a href={zap} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-3.5 w-3.5" />Pedir no WhatsApp</a>
                    </Button>
                  )}
                  {!fornecedor && (
                    <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" asChild>
                      <Link to="/fornecedores">Cadastrar fornecedores</Link>
                    </Button>
                  )}
                </div>
              </div>
              <div className="divide-y divide-border">
                {lista.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {p.nome}
                        {p.modelo && <span className="text-muted-foreground"> · {p.modelo}</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <span className={Number(p.estoque) === 0 ? "font-semibold text-[var(--destructive)]" : ""}>
                          {Number(p.estoque) === 0 ? "Esgotado" : `${p.estoque} em estoque`}
                        </span>
                        {` · mínimo ${p.minimo}`}
                        {vendidos ? ` · vendeu ${p.vendido30} em 30 dias` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="hidden text-xs text-muted-foreground sm:inline">Comprar</span>
                      <Input
                        type="number"
                        min="0"
                        className="h-8 w-20"
                        aria-label={`Quantidade a comprar de ${p.nome}`}
                        value={ajustes[p.id] ?? p.sugestao}
                        onChange={(e) => setAjustes((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
