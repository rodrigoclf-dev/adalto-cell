import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CreditCard, CheckCircle2, Clock, Zap, Send, Loader2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { SaleFormDialog } from "@/components/sale-form-dialog"
import { registrarAuditoria } from "@/lib/auditoria"
import { useEmpresa } from "@/contexts/empresa-context"

function statusDe(estoque) {
  if (estoque === 0) return "Esgotado"
  if (estoque <= 5) return "Estoque baixo"
  return "Em estoque"
}

function clienteParaFront(row) {
  return { id: row.id, nome: row.nome, telefone: row.telefone, email: row.email, cidade: row.cidade, totalCompras: Number(row.total_compras) }
}

function produtoParaFront(row) {
  return { id: row.id, nome: row.nome, categoria: row.categoria, modelo: row.modelo, precoCusto: Number(row.preco_custo), preco: Number(row.preco), estoque: row.estoque, status: statusDe(row.estoque) }
}

const STATUS_COR = {
  approved: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  pending: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  in_process: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  rejected: "bg-red-500/10 text-red-400 border-red-500/20",
  cancelled: "bg-red-500/10 text-red-400 border-red-500/20",
}

const STATUS_ROTULO = {
  approved: "Aprovado",
  pending: "Pendente",
  in_process: "Em processamento",
  rejected: "Recusado",
  cancelled: "Cancelado",
}

function CobrarPointDialog({ config }) {
  const [open, setOpen] = useState(false)
  const [valor, setValor] = useState("")
  const [tipoPagamento, setTipoPagamento] = useState("debit")
  const [enviando, setEnviando] = useState(false)
  const [sucesso, setSucesso] = useState(false)

  async function handleCobrar(e) {
    e.preventDefault()
    const valorNum = Number(valor)
    if (!valorNum || valorNum <= 0 || enviando) return

    if (!config?.mpDeviceId) {
      alert("Configure o ID da Maquininha (S/N) na tela de Configurações > Maquininha & Pix antes de cobrar.")
      return
    }

    setEnviando(true)
    setSucesso(false)

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const resp = await fetch(
        `https://wlystegrhhqwszvcdbdg.supabase.co/functions/v1/mp-cobrar-maquininha`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.access_token ?? ""}`,
          },
          body: JSON.stringify({
            device_id: config.mpDeviceId,
            amount: valorNum,
            payment_type: tipoPagamento,
          }),
        }
      )

      const dados = await resp.json()

      if (!resp.ok) {
        alert("Erro ao disparar cobrança: " + (dados.erro ?? JSON.stringify(dados)))
        setEnviando(false)
        return
      }

      setEnviando(false)
      setSucesso(true)
      setTimeout(() => {
        setOpen(false)
        setValor("")
        setSucesso(false)
      }, 2000)
    } catch (err) {
      alert("Erro ao conectar com o servidor: " + err.message)
      setEnviando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 shadow-[0_0_16px_-4px_rgba(139,92,246,0.6)]">
          <Send className="h-4 w-4" />
          Cobrar na Point
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-violet-400" />
            Disparar cobrança na Maquininha
          </DialogTitle>
        </DialogHeader>

        {sucesso ? (
          <div className="py-8 text-center space-y-3">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 shadow-[0_0_24px_-4px_rgba(16,185,129,0.5)]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <p className="text-lg font-bold text-emerald-400">Cobrança enviada com sucesso!</p>
            <p className="text-xs text-muted-foreground">
              A maquininha Point acendeu. Peça ao cliente para aproximar ou inserir o cartão.
            </p>
          </div>
        ) : (
          <form onSubmit={handleCobrar} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label>Valor da cobrança (R$)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
                <Input
                  autoFocus
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="0,00"
                  className="pl-8 text-lg font-bold"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Forma de pagamento</Label>
              <Select value={tipoPagamento} onValueChange={setTipoPagamento}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="debit">Débito</SelectItem>
                  <SelectItem value="credit">Crédito</SelectItem>
                  <SelectItem value="pix">Pix (na maquininha)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <p className="text-xs text-muted-foreground">
              Dispositivo configurado: <code className="text-foreground">{config?.mpDeviceId || "Nenhum ID configurado em Configurações"}</code>
            </p>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!valor || Number(valor) <= 0 || enviando} className="gap-2">
                {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
                {enviando ? "Enviando pra maquininha..." : "Enviar cobrança"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function Maquininha() {
  const { empresaId } = useEmpresa()
  const [carregando, setCarregando] = useState(true)
  const [clientes, setClientes] = useState([])
  const [produtos, setProdutos] = useState([])
  const [pagamentos, setPagamentos] = useState([])
  const [configLoja, setConfigLoja] = useState(null)
  const [registrandoId, setRegistrandoId] = useState(null)

  useEffect(() => {
    if (empresaId) carregarTudo()
    const canal = supabase
      .channel("pagamentos_maquininha")
      .on("postgres_changes", { event: "*", schema: "public", table: "pagamentos_maquininha" }, () => carregarPagamentos())
      .subscribe()
    return () => supabase.removeChannel(canal)
  }, [empresaId])

  async function carregarTudo() {
    if (!empresaId) return
    const [clientesRes, produtosRes, pagRes, configRes] = await Promise.all([
      supabase.from("clientes").select("*"),
      supabase.from("produtos").select("*"),
      supabase
        .from("pagamentos_maquininha")
        .select("*")
        .eq("empresa_id", empresaId)
        .order("criado_em", { ascending: false }),
      supabase.from("configuracoes").select("mp_device_id").eq("empresa_id", empresaId).maybeSingle(),
    ])
    setClientes((clientesRes.data ?? []).map(clienteParaFront))
    setProdutos((produtosRes.data ?? []).map(produtoParaFront))
    setPagamentos(pagRes.data ?? [])
    if (!configRes.error && configRes.data) {
      setConfigLoja({
        mpDeviceId: configRes.data.mp_device_id,
      })
    }
    setCarregando(false)
  }

  async function carregarPagamentos() {
    if (!empresaId) return
    const { data } = await supabase
      .from("pagamentos_maquininha")
      .select("*")
      .eq("empresa_id", empresaId)
      .order("criado_em", { ascending: false })
    if (data) setPagamentos(data)
  }

  async function handleAddSale(novaVenda, pagamentoMaquininha) {
    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return false
    }

    const { data: vendaCriada, error: erroVenda } = await supabase
      .from("vendas")
      .insert({
        cliente_id: novaVenda.clienteId,
        total: novaVenda.total,
        status_pagamento: "pago",
        forma_pagamento: "maquininha",
        empresa_id: empresaId,
      })
      .select()
      .single()

    if (erroVenda) {
      alert("Erro ao registrar venda: " + erroVenda.message)
      return false
    }

    const itensParaBanco = novaVenda.itens.map((item) => ({
      venda_id: vendaCriada.id,
      produto_id: item.produtoId,
      nome_produto: item.nome,
      preco_unitario: item.preco,
      custo_unitario: item.custoUnitario,
      quantidade: item.quantidade,
      empresa_id: empresaId,
    }))

    const { error: erroItens } = await supabase.from("venda_itens").insert(itensParaBanco)
    if (erroItens) {
      alert("Erro ao salvar itens da venda: " + erroItens.message)
      return false
    }

    for (const item of novaVenda.itens) {
      const produtoAtual = produtos.find((p) => p.id === item.produtoId)
      if (!produtoAtual) continue
      const novoEstoque = produtoAtual.estoque - item.quantidade
      await supabase.from("produtos").update({ estoque: novoEstoque }).eq("id", item.produtoId)
    }

    const clienteAtual = clientes.find((c) => c.id === novaVenda.clienteId)
    if (clienteAtual) {
      const novoTotalCompras = (clienteAtual.totalCompras ?? 0) + novaVenda.total
      await supabase.from("clientes").update({ total_compras: novoTotalCompras }).eq("id", novaVenda.clienteId)
    }

    await supabase.from("pagamentos_maquininha").update({ venda_id: vendaCriada.id }).eq("id", pagamentoMaquininha.id)

    setProdutos((prev) =>
      novaVenda.itens.reduce((acc, item) => {
        const p = acc.find((x) => x.id === item.produtoId)
        if (p) p.estoque = p.estoque - item.quantidade
        return acc
      }, [...prev])
    )

    registrarAuditoria({
      acao: "criar",
      entidade: "venda",
      entidadeId: vendaCriada.id,
      entidadeNome: `Maquininha — ${clienteAtual?.nome ?? "Avulsos"} — R$ ${Number(vendaCriada.total).toLocaleString("pt-BR")}`,
      empresaId,
    })

    return true
  }

  async function onAddSaleWrapper(novaVenda) {
    const pagamento = pagamentos.find((p) => p.id === registrandoId)
    const ok = await handleAddSale(novaVenda, pagamento)
    if (ok) {
      carregarPagamentos()
      setRegistrandoId(null)
    }
  }

  const naoVinculados = pagamentos.filter((p) => !p.venda_id && p.status === "approved")
  const vinculados = pagamentos.filter((p) => p.venda_id)
  const pendentes = pagamentos.filter((p) => !p.venda_id && p.status !== "approved")

  if (carregando) {
    return <p className="text-muted-foreground">Carregando maquininha...</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500 dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Maquininha</h1>
            <p className="text-sm text-muted-foreground">Cobranças Point e pagamentos recebidos</p>
          </div>
        </div>
        <CobrarPointDialog config={configLoja} />
      </div>

      {naoVinculados.length === 0 && pendentes.length === 0 && vinculados.length === 0 && (
        <Card className="card-glow border-border">
          <CardContent className="py-12 text-center">
            <CreditCard className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              Nenhum pagamento da maquininha chegou ainda. Use o botão "Cobrar na Point" acima para enviar cobranças direto pra maquininha.
            </p>
          </CardContent>
        </Card>
      )}

      {naoVinculados.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-violet-400 uppercase tracking-wide">Aguardando registro ({naoVinculados.length})</p>
          {naoVinculados.map((p) => (
            <Card key={p.id} className="card-glow border-violet-500/30 bg-gradient-to-r from-violet-500/5 to-transparent">
              <CardContent className="py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg font-bold">R$ {Number(p.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(p.criado_em).toLocaleString("pt-BR")} · {p.tipo_pagamento ?? p.metodo_pagamento ?? "maquininha"}
                    </p>
                  </div>
                </div>
                <SaleFormDialog
                  clientes={clientes}
                  produtos={produtos}
                  onAddSale={onAddSaleWrapper}
                  onClienteCriado={(novo) => setClientes((prev) => [...prev, novo])}
                  trigger={
                    <Button className="gap-2 shrink-0" onClick={() => setRegistrandoId(p.id)}>
                      <Zap className="h-4 w-4" />
                      Registrar venda
                    </Button>
                  }
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {pendentes.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-amber-400 uppercase tracking-wide">Em processamento ({pendentes.length})</p>
          {pendentes.map((p) => (
            <Card key={p.id} className="card-glow border-amber-500/20">
              <CardContent className="py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-lg font-bold">R$ {Number(p.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(p.criado_em).toLocaleString("pt-BR")} · aguardando confirmação
                    </p>
                  </div>
                </div>
                <Badge className={`${STATUS_COR[p.status] ?? ""} border`}>{STATUS_ROTULO[p.status] ?? p.status}</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {vinculados.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Já registrados ({vinculados.length})</p>
          {vinculados.map((p) => (
            <Card key={p.id} className="card-glow border-border opacity-70">
              <CardContent className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">R$ {Number(p.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
                    <p className="text-xs text-muted-foreground">Venda #{p.venda_id}</p>
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">{new Date(p.criado_em).toLocaleDateString("pt-BR")}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}