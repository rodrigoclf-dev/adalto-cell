import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { FileText, Plus, Search, ShoppingCart, ShieldCheck, Check, X, Trash2, MessageCircle, ArrowLeft, Truck } from "lucide-react"
import { SaleFormDialog } from "@/components/sale-form-dialog"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador, usePermissao } from "@/contexts/operador-context"
import { MODULOS } from "@/lib/permissoes"
import { clienteParaFront } from "@/pages/vendas"
import { LABEL_FORMA_PAGAMENTO } from "@/lib/vendas"
import { meuLimiteDesconto } from "@/lib/comissoes"
import { linkWhatsApp } from "@/lib/whatsapp"
import { registrarAuditoria } from "@/lib/auditoria"
import {
  SITUACOES_ORCAMENTO, listarOrcamentos, criarOrcamento, mudarSituacaoOrcamento,
  liberarDesconto, excluirOrcamento, converterEmVenda,
} from "@/lib/orcamentos"

function reais(v) {
  return `R$ ${Number(v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function dataCurta(iso) {
  if (!iso) return ""
  const d = iso.length === 10 ? new Date(iso + "T12:00:00") : new Date(iso)
  return d.toLocaleDateString("pt-BR")
}

function vencido(orc) {
  if (!orc.validade || !["aberto", "aprovado", "aguardando_liberacao"].includes(orc.situacao)) return false
  return new Date(orc.validade + "T23:59:59") < new Date()
}

function SituacaoOrcamento({ situacao }) {
  const s = SITUACOES_ORCAMENTO[situacao] ?? SITUACOES_ORCAMENTO.aberto
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ color: s.cor, background: `color-mix(in srgb, ${s.cor} 12%, transparent)` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: s.cor }} />
      {s.label}
    </span>
  )
}

function textoWhatsApp(orc, nomeLoja, clienteNome) {
  const linhas = [
    `*Orçamento #${orc.id}${nomeLoja ? " — " + nomeLoja : ""}*`,
    clienteNome ? `Cliente: ${clienteNome}` : null,
    "",
    ...orc.itens.map((i) => `${i.quantidade}x ${i.nome} — ${reais(i.preco * i.quantidade)}`),
    "",
    orc.desconto > 0 ? `Desconto: ${reais(orc.desconto)}` : null,
    `*Total: ${reais(orc.total)}*`,
    orc.validade ? `Válido até ${dataCurta(orc.validade)}` : null,
    orc.observacao ? `\n${orc.observacao}` : null,
  ]
  return linhas.filter((l) => l !== null).join("\n")
}

const FORMAS = Object.entries(LABEL_FORMA_PAGAMENTO)

export function Orcamentos() {
  const { empresaId } = useEmpresa()
  const { operador, equipe } = useOperador()
  const podeCriar = usePermissao(MODULOS.VENDAS, "criar")
  const ehGestor = operador?.papel === "Dono" || operador?.papel === "Gerente"

  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [orcamentos, setOrcamentos] = useState([])
  const [clientes, setClientes] = useState([])
  const [produtos, setProdutos] = useState([])
  const [servicos, setServicos] = useState([])
  const [nomeLoja, setNomeLoja] = useState("")
  const [limiteDesconto, setLimiteDesconto] = useState(0)
  const [busca, setBusca] = useState("")
  const [filtro, setFiltro] = useState("ativos")
  const [converter, setConverter] = useState(null) // orçamento sendo convertido
  const [excluir, setExcluir] = useState(null)

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  useEffect(() => {
    if (!operador) return
    meuLimiteDesconto({ empresaId, usuarioId: operador.id, papel: operador.papel }).then(setLimiteDesconto)
  }, [empresaId, operador?.id, operador?.papel])

  async function carregar() {
    if (!empresaId) {
      setCarregando(false)
      return
    }
    setCarregando(true)
    const [orcRes, cliRes, prodRes, servRes, cfgRes] = await Promise.all([
      listarOrcamentos(),
      supabase.from("clientes").select("*"),
      supabase.from("produtos").select("*"),
      supabase.from("servicos").select("id, nome, preco"),
      supabase.from("configuracoes").select("nome_loja").eq("empresa_id", empresaId).maybeSingle(),
    ])
    if (orcRes.erro || cliRes.error || prodRes.error) {
      setErro(orcRes.erro ?? cliRes.error?.message ?? prodRes.error?.message)
      setCarregando(false)
      return
    }
    setOrcamentos(orcRes.data)
    setClientes(cliRes.data.map(clienteParaFront))
    setProdutos(
      prodRes.data.map((p) => ({
        id: p.id, nome: p.nome, modelo: p.modelo, categoria: p.categoria, codigoBarras: p.codigo_barras ?? null,
        preco: Number(p.preco), precoCusto: Number(p.preco_custo), estoque: p.estoque,
      }))
    )
    setServicos(servRes.error ? [] : (servRes.data ?? []).map((s) => ({ id: s.id, nome: s.nome, preco: Number(s.preco) })))
    setNomeLoja(cfgRes.data?.nome_loja ?? "")
    setErro(null)
    setCarregando(false)
  }

  function atualizarNaLista(orc) {
    setOrcamentos((prev) => prev.map((o) => (o.id === orc.id ? orc : o)))
  }

  async function handleNovo(dados) {
    const { data, erro: e } = await criarOrcamento({
      empresaId,
      clienteId: dados.clienteId,
      itens: dados.itens,
      subtotal: dados.subtotal,
      desconto: dados.desconto,
      total: dados.total,
      validade: dados.validade,
      observacao: dados.observacao,
      precisaLiberacao: dados.precisaLiberacao,
    })
    if (e) {
      alert(e)
      return
    }
    setOrcamentos((prev) => [data, ...prev])
  }

  async function handleSituacao(orc, situacao) {
    const { data, erro: e } = await mudarSituacaoOrcamento(orc.id, situacao)
    if (e) {
      alert(e)
      return
    }
    atualizarNaLista(data)
  }

  async function handleLiberar(orc) {
    const { data, erro: e } = await liberarDesconto(orc.id, operador?.id)
    if (e) {
      alert(e)
      return
    }
    registrarAuditoria({
      acao: "liberar desconto",
      entidade: "orcamento",
      entidadeId: orc.id,
      entidadeNome: `Orçamento #${orc.id} — desconto de ${reais(orc.desconto)}`,
      empresaId,
    })
    atualizarNaLista(data)
  }

  async function handleExcluir(orc) {
    const { erro: e } = await excluirOrcamento(orc.id)
    if (e) {
      alert(e)
      return
    }
    setOrcamentos((prev) => prev.filter((o) => o.id !== orc.id))
  }

  const nomeCliente = (id) => clientes.find((c) => c.id === id)?.nome ?? "Sem cliente"
  const nomeVendedor = (id) => {
    const m = equipe.find((e) => e.usuario_id === id)
    return m ? m.nome_exibicao?.trim() || m.email : null
  }

  const filtrados = orcamentos.filter((o) => {
    if (filtro === "ativos" && !["aberto", "aguardando_liberacao", "aprovado"].includes(o.situacao)) return false
    if (filtro !== "ativos" && filtro !== "todos" && o.situacao !== filtro) return false
    const q = busca.trim().toLowerCase()
    if (!q) return true
    return nomeCliente(o.clienteId).toLowerCase().includes(q) || String(o.id).includes(q)
  })

  const abertos = orcamentos.filter((o) => ["aberto", "aprovado"].includes(o.situacao))
  const aguardando = orcamentos.filter((o) => o.situacao === "aguardando_liberacao")
  const convertidos = orcamentos.filter((o) => o.situacao === "convertido").length
  const finalizados = orcamentos.filter((o) => ["convertido", "recusado"].includes(o.situacao)).length
  const taxaConversao = finalizados > 0 ? Math.round((convertidos / finalizados) * 100) : 0

  if (carregando) return <p className="text-muted-foreground">Carregando orçamentos...</p>
  if (erro) return <p className="text-red-500">Erro ao carregar orçamentos: {erro}</p>

  const filtros = [
    ["ativos", "Em andamento"],
    ["todos", "Todos"],
    ...Object.entries(SITUACOES_ORCAMENTO).map(([id, s]) => [id, s.label]),
  ]

  return (
    <div className="lg-canvas space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Link to="/vendas" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3 w-3" /> Vendas
          </Link>
          <p className="lg-eyebrow mt-2">Operação comercial</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Orçamentos</h1>
          <p className="mt-1 text-sm text-muted-foreground">Monte propostas, mande pro cliente e transforme em venda quando ele aprovar.</p>
        </div>
        {podeCriar && (
          <SaleFormDialog
            modoOrcamento
            clientes={clientes}
            produtos={produtos}
            servicos={servicos}
            limiteDesconto={limiteDesconto}
            onAddSale={handleNovo}
            onClienteCriado={(c) => setClientes((prev) => [...prev, c])}
            trigger={<Button variant="signal" className="gap-2"><Plus className="h-4 w-4" />Novo orçamento</Button>}
          />
        )}
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="lg-solid rounded-2xl p-4">
          <p className="text-xs font-medium text-muted-foreground">Em aberto</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{reais(abertos.reduce((s, o) => s + o.total, 0))}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{abertos.length} orçamento{abertos.length === 1 ? "" : "s"}</p>
        </div>
        <div className="lg-solid rounded-2xl p-4">
          <p className="text-xs font-medium text-muted-foreground">Aguardando liberação</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{aguardando.length}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{ehGestor ? "precisam da sua liberação" : "esperando o gerente"}</p>
        </div>
        <div className="lg-solid rounded-2xl p-4">
          <p className="text-xs font-medium text-muted-foreground">Taxa de conversão</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{taxaConversao}%</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{convertidos} virou venda de {finalizados} finalizados</p>
        </div>
      </section>

      <div className="lg-solid flex flex-col gap-3 rounded-2xl px-4 py-3 sm:px-5">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por cliente ou número..."
            className="h-10 rounded-full border-transparent bg-muted/50 pl-9 shadow-none"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {filtros.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltro(id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filtro === id ? "border-transparent bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="lg-glass overflow-hidden rounded-2xl">
        {filtrados.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <FileText className="mx-auto mb-3 h-6 w-6 text-muted-foreground/55" />
            <p className="font-medium">Nenhum orçamento aqui</p>
            <p className="mt-1 text-sm text-muted-foreground">Crie um orçamento pra mandar pro cliente.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtrados.map((orc) => {
              const cliente = clientes.find((c) => c.id === orc.clienteId)
              const zap = cliente?.telefone ? linkWhatsApp(cliente.telefone, textoWhatsApp(orc, nomeLoja, cliente.nome)) : null
              const meu = orc.vendedorId === operador?.id
              const podeMexer = ehGestor || meu
              const ativo = ["aberto", "aprovado"].includes(orc.situacao)
              const vendedor = nomeVendedor(orc.vendedorId)
              return (
                <div key={orc.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">#{orc.id}</span>
                      <p className="truncate font-medium">{nomeCliente(orc.clienteId)}</p>
                      <SituacaoOrcamento situacao={orc.situacao} />
                      {vencido(orc) && <span className="text-[11px] font-medium text-[var(--destructive)]">Vencido</span>}
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {orc.itens.map((i) => `${i.quantidade}x ${i.nome}`).join(", ")}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Criado em {dataCurta(orc.criadoEm)}
                      {orc.validade ? ` · válido até ${dataCurta(orc.validade)}` : ""}
                      {vendedor ? ` · ${vendedor}` : ""}
                      {orc.liberadoPor ? ` · desconto liberado por ${nomeVendedor(orc.liberadoPor) ?? "gerente"}` : ""}
                    </p>
                  </div>

                  <div className="text-right">
                    {orc.desconto > 0 && <p className="text-[11px] text-muted-foreground">desconto {reais(orc.desconto)}</p>}
                    <p className="font-mono text-lg font-semibold tabular-nums">{reais(orc.total)}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 sm:justify-end">
                    {zap && (
                      <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-xs" asChild>
                        <a href={zap} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-3.5 w-3.5" />Enviar</a>
                      </Button>
                    )}
                    {orc.situacao === "aguardando_liberacao" && ehGestor && (
                      <>
                        <Button size="sm" className="h-8 gap-1.5 px-2 text-xs" onClick={() => handleLiberar(orc)}>
                          <ShieldCheck className="h-3.5 w-3.5" />Liberar desconto
                        </Button>
                        <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-xs" onClick={() => handleSituacao(orc, "recusado")}>
                          <X className="h-3.5 w-3.5" />Recusar
                        </Button>
                      </>
                    )}
                    {orc.situacao === "aberto" && podeMexer && (
                      <>
                        <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-xs" onClick={() => handleSituacao(orc, "aprovado")}>
                          <Check className="h-3.5 w-3.5" />Cliente aprovou
                        </Button>
                        <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-xs" onClick={() => handleSituacao(orc, "recusado")}>
                          <X className="h-3.5 w-3.5" />Recusou
                        </Button>
                      </>
                    )}
                    {ativo && podeMexer && podeCriar && (
                      <Button variant="signal" size="sm" className="h-8 gap-1.5 px-2 text-xs" onClick={() => setConverter(orc)}>
                        <ShoppingCart className="h-3.5 w-3.5" />Virar venda
                      </Button>
                    )}
                    {ehGestor && orc.situacao !== "convertido" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:bg-red-500/10 hover:text-red-500"
                        onClick={() => setExcluir(orc)}
                        aria-label="Excluir orçamento"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <ConverterDialog
        orcamento={converter}
        clientes={clientes}
        empresaId={empresaId}
        onOpenChange={(v) => !v && setConverter(null)}
        onConvertido={(orc, venda) => {
          atualizarNaLista({ ...orc, situacao: "convertido", vendaId: venda.id })
          setConverter(null)
        }}
      />

      <AlertDialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir orçamento #{excluir?.id}?</AlertDialogTitle>
            <AlertDialogDescription>Ele some da lista e não dá pra desfazer. Vendas já feitas não são afetadas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-red-500 text-white hover:bg-red-600" onClick={() => handleExcluir(excluir)}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ConverterDialog({ orcamento, clientes, empresaId, onOpenChange, onConvertido }) {
  const [formaPagamento, setFormaPagamento] = useState("dinheiro")
  const [entregarDepois, setEntregarDepois] = useState(false)
  const [clienteId, setClienteId] = useState("")
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!orcamento) return
    setFormaPagamento("dinheiro")
    setEntregarDepois(false)
    const avulso = clientes.find((c) => c.nome.trim().toLowerCase() === "avulsos")
    setClienteId(String(orcamento.clienteId ?? avulso?.id ?? ""))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orcamento?.id])

  if (!orcamento) return null

  async function confirmar() {
    const cliente = clientes.find((c) => String(c.id) === String(clienteId))
    if (!cliente) {
      alert("Escolha o cliente da venda.")
      return
    }
    setSalvando(true)
    const { data, erro, avisos } = await converterEmVenda({
      empresaId,
      orcamento,
      clienteId: cliente.id,
      clienteNome: cliente.nome,
      formaPagamento,
      situacao: entregarDepois ? "aguardando_entrega" : "concluida",
    })
    setSalvando(false)
    if (erro) {
      alert(erro)
      return
    }
    if (avisos?.length) alert(`Venda #${data.id} registrada, mas atenção: ${avisos.join(", ")}.`)
    onConvertido(orcamento, data)
  }

  return (
    <Dialog open={!!orcamento} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" />Transformar em venda</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Orçamento #{orcamento.id} · {reais(orcamento.total)}. O estoque baixa e a venda entra no Financeiro.
          </p>
        </DialogHeader>

        <div className="space-y-2">
          <Label>Cliente</Label>
          <Select value={clienteId} onValueChange={setClienteId}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Escolha o cliente" /></SelectTrigger>
            <SelectContent>
              {clientes.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Forma de pagamento</Label>
          <Select value={formaPagamento} onValueChange={setFormaPagamento}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {FORMAS.map(([id, label]) => (
                <SelectItem key={id} value={id}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm text-muted-foreground">
            <input type="checkbox" className="size-4 accent-[var(--signal)]" checked={entregarDepois} onChange={(e) => setEntregarDepois(e.target.checked)} />
            <Truck className="h-3.5 w-3.5" />
            Entregar depois
          </label>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button variant="signal" disabled={salvando} onClick={confirmar}>
            {salvando ? "Registrando..." : "Registrar venda"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
