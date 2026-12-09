import { useState, useEffect } from "react"
import { useEmpresa } from "@/contexts/empresa-context"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
import { Search, Wrench, Clock, CheckCircle2, Wallet, Trash2, Pencil, Phone } from "lucide-react"
import { OSFormDialog, STATUS_LISTA } from "@/components/os-form-dialog"
import { PixCobrancaDialog } from "@/components/pix-cobranca-dialog"
import { supabase } from "@/lib/supabase"
import { registrarAuditoria } from "@/lib/auditoria"

// Nome exato do cliente "coringa" usado pra OS/vendas sem cliente cadastrado.
// Precisa bater com o nome cadastrado na aba Clientes (mesmo usado no sale-form-dialog).
const NOME_CLIENTE_AVULSO = "Avulsos"

function clienteParaFront(row) {
  return {
    id: row.id,
    nome: row.nome,
    telefone: row.telefone,
    email: row.email,
    cidade: row.cidade,
    totalCompras: Number(row.total_compras),
  }
}

const STATUS_CONFIG = {
  "Aguardando avaliação": { classes: "bg-slate-500/10 text-slate-400 border-slate-500/20" },
  "Aguardando peça": { classes: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  "Em conserto": { classes: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  "Pronto p/ retirada": { classes: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  "Entregue": { classes: "bg-violet-500/10 text-violet-400 border-violet-500/20" },
  "Cancelado": { classes: "bg-red-500/10 text-red-400 border-red-500/20" },
}

// ---------- conversões banco <-> front ----------

function paraFront(row) {
  return {
    id: row.id,
    clienteId: row.cliente_id,
    clienteNome: row.cliente_nome,
    clienteTelefone: row.cliente_telefone,
    aparelho: row.aparelho,
    defeito: row.defeito,
    observacoes: row.observacoes,
    valorOrcado: Number(row.valor_orcado),
    valorFinal: Number(row.valor_final),
    status: row.status,
    data: row.criado_em,
    entregueEm: row.entregue_em,
  }
}

function paraBanco(os) {
  return {
    cliente_id: os.clienteId,
    cliente_nome: os.clienteNome,
    cliente_telefone: os.clienteTelefone,
    aparelho: os.aparelho,
    defeito: os.defeito,
    observacoes: os.observacoes,
    valor_orcado: os.valorOrcado,
    valor_final: os.valorFinal,
    status: os.status,
    entregue_em: os.entregueEm ?? null,
  }
}

function formatarData(iso) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
}

function OSCard({ os, onEdit, onDelete, onChangeStatus, esmaecido = false }) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const config = STATUS_CONFIG[os.status] ?? STATUS_CONFIG["Aguardando avaliação"]

  return (
    <>
      <Card className={`card-glow border-border shadow-md ${esmaecido ? "opacity-75" : ""}`}>
        <CardContent className="pt-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold truncate">{os.aparelho}</p>
              <p className="text-sm text-muted-foreground truncate">{os.clienteNome}</p>
              {os.clienteTelefone && (
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                  <Phone className="h-3 w-3" /> {os.clienteTelefone}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10"
                onClick={() => onEdit(os)}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                onClick={() => setConfirmOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <p className="text-sm text-muted-foreground line-clamp-2">{os.defeito}</p>

          <div className="flex items-center justify-between gap-2 pt-1">
            <Select value={os.status} onValueChange={(novoStatus) => onChangeStatus(os, novoStatus)}>
              <SelectTrigger className={`h-7 w-auto text-xs border rounded-full px-3 gap-1 ${config.classes}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_LISTA.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="text-right shrink-0">
              <p className="text-xs text-muted-foreground">{formatarData(os.data)}</p>
              <p className="text-sm font-semibold">
                R$ {(os.status === "Entregue" ? os.valorFinal : os.valorOrcado).toLocaleString("pt-BR")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir ordem de serviço?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que quer excluir a OS de "{os.clienteNome}" ({os.aparelho})? Essa ação não pode ser
              desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600 text-white"
              onClick={() => onDelete(os.id)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function Assistencia({ clientes, setClientes, vendas, setVendas }) {
  const { empresaId } = useEmpresa()
  const [ordens, setOrdens] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [editando, setEditando] = useState(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [configLoja, setConfigLoja] = useState(null)
  const [vendaParaCobranca, setVendaParaCobranca] = useState(null)

  useEffect(() => {
    carregarTudo()
  }, [])

  async function carregarTudo() {
    setCarregando(true)

    const [clientesRes, ordensRes, configRes] = await Promise.all([
      supabase.from("clientes").select("*"),
      supabase.from("ordens_servico").select("*").order("criado_em", { ascending: false }),
      supabase.from("configuracoes").select("*").eq("id", 1).single(),
    ])

    if (clientesRes.error || ordensRes.error) {
      setErro(clientesRes.error?.message ?? ordensRes.error?.message)
      setCarregando(false)
      return
    }

    setClientes(clientesRes.data.map(clienteParaFront))
    setOrdens(ordensRes.data.map(paraFront))

    if (!configRes.error) {
      setConfigLoja({
        nomeLoja: configRes.data.nome_loja,
        cidade: configRes.data.cidade,
        chavePix: configRes.data.chave_pix,
      })
    }

    setErro(null)
    setCarregando(false)
  }

  async function handleAddOS(novaOS) {
    if (!empresaId) {
      alert("Não foi possível identificar a empresa do usuário logado.")
      return
    }

    const { data, error } = await supabase
      .from("ordens_servico")
      .insert({ ...paraBanco(novaOS), empresa_id: empresaId })
      .select()
      .single()

    if (error) {
      alert("Erro ao abrir OS: " + error.message)
      return
    }
    setOrdens((prev) => [paraFront(data), ...prev])
  }

  async function handleEditOS(osAtualizada) {
    const osAnterior = ordens.find((o) => o.id === osAtualizada.id)
    const viroEntregueAgora =
      osAnterior && osAnterior.status !== "Entregue" && osAtualizada.status === "Entregue"

    // se acabou de virar "Entregue", usa o valor final (ou o orçado, se o final não foi preenchido)
    const valorCobrado = viroEntregueAgora
      ? osAtualizada.valorFinal || osAtualizada.valorOrcado
      : osAtualizada.valorFinal

    const dadosParaSalvar = viroEntregueAgora
      ? { ...osAtualizada, valorFinal: valorCobrado, entregueEm: new Date().toISOString() }
      : osAtualizada

    const { data, error } = await supabase
      .from("ordens_servico")
      .update(paraBanco(dadosParaSalvar))
      .eq("id", osAtualizada.id)
      .select()
      .single()

    if (error) {
      alert("Erro ao editar OS: " + error.message)
      return
    }

    const osSalva = paraFront(data)
    setOrdens((prev) => prev.map((o) => (o.id === data.id ? osSalva : o)))
    setEditando(null)

    if (viroEntregueAgora) {
      await registrarVendaDoConserto(osSalva)
    }
  }

  async function registrarVendaDoConserto(os) {
    // Se a OS é de um cliente avulso (sem cadastro vinculado), a venda não pode
    // ficar com cliente_id nulo, senão aparece "Cliente removido" em Vendas.
    // Usamos o mesmo cliente coringa "Avulsos" que as vendas de balcão já usam.
    let clienteIdParaVenda = os.clienteId

    if (!clienteIdParaVenda) {
      const clienteAvulso = clientes.find(
        (c) => c.nome.trim().toLowerCase() === NOME_CLIENTE_AVULSO.toLowerCase()
      )
      clienteIdParaVenda = clienteAvulso?.id ?? null

      if (!clienteIdParaVenda) {
        alert(
          `Conserto marcado como entregue, mas não encontrei um cliente "${NOME_CLIENTE_AVULSO}" cadastrado ` +
            `pra registrar a venda avulsa. Cadastre um cliente com esse nome na aba Clientes.`
        )
        return
      }
    }

    if (!empresaId) {
      alert("Conserto marcado como entregue, mas não foi possível identificar a empresa do usuário logado.")
      return
    }

    const { data: vendaCriada, error: erroVenda } = await supabase
      .from("vendas")
      .insert({ cliente_id: clienteIdParaVenda, total: os.valorFinal, empresa_id: empresaId })
      .select()
      .single()

    if (erroVenda) {
      alert("Conserto marcado como entregue, mas houve erro ao gerar a venda: " + erroVenda.message)
      return
    }

    // custo_unitario = valor orçado: é o que faz o lucro fechar certo
    // (lucro da venda = preco_unitario - custo_unitario = valorFinal - valorOrcado)
    const { error: erroItem } = await supabase.from("venda_itens").insert({
      venda_id: vendaCriada.id,
      produto_id: null,
      nome_produto: `Conserto - ${os.aparelho}`,
      preco_unitario: os.valorFinal,
      custo_unitario: os.valorOrcado,
      quantidade: 1,
      empresa_id: empresaId,
    })

    if (erroItem) {
      alert("Venda criada, mas houve erro ao salvar o item do conserto: " + erroItem.message)
    }

    // soma no total gasto do cliente (cadastrado ou "Avulsos")
    const cliente = clientes.find((c) => c.id === clienteIdParaVenda)
    const novoTotalCompras = (cliente?.totalCompras ?? 0) + os.valorFinal

    await supabase.from("clientes").update({ total_compras: novoTotalCompras }).eq("id", clienteIdParaVenda)
    setClientes((prev) =>
      prev.map((c) => (c.id === clienteIdParaVenda ? { ...c, totalCompras: novoTotalCompras } : c))
    )

    // registra a venda no estado compartilhado (mesmo array usado por Vendas.jsx
    // e Agenda.jsx) pra aparecer imediatamente nas duas telas, sem precisar
    // trocar de aba pra forçar um refetch.
    if (setVendas) {
      setVendas((prev) => [
        {
          id: vendaCriada.id,
          clienteId: clienteIdParaVenda,
          clienteNome: cliente?.nome ?? os.clienteNome,
          itens: [
            {
              produtoId: null,
              nome: `Conserto - ${os.aparelho}`,
              preco: os.valorFinal,
              custoUnitario: os.valorOrcado,
              quantidade: 1,
            },
          ],
          total: Number(vendaCriada.total),
          data: vendaCriada.criado_em,
        },
        ...prev,
      ])
    }

    setVendaParaCobranca({
      id: vendaCriada.id,
      total: Number(vendaCriada.total),
      clienteNome: cliente?.nome ?? os.clienteNome,
      telefone: cliente?.telefone ?? os.clienteTelefone,
      itens: [{ nome: `Conserto - ${os.aparelho}`, preco: os.valorFinal, quantidade: 1 }],
      data: vendaCriada.criado_em,
    })
  }

  async function handleChangeStatus(os, novoStatus) {
    await handleEditOS({ ...os, status: novoStatus })
    registrarAuditoria({
      acao: "status",
      entidade: "ordem_servico",
      entidadeId: os.id,
      entidadeNome: `${os.clienteNome} — ${os.aparelho}`,
      alteracoes: { status: { de: os.status, para: novoStatus } },
    })
  }

  async function handleDeleteOS(id) {
    const os = ordens.find((o) => o.id === id)
    const { error } = await supabase.from("ordens_servico").delete().eq("id", id)
    if (error) {
      alert("Erro ao excluir OS: " + error.message)
      return
    }
    setOrdens((prev) => prev.filter((o) => o.id !== id))
    registrarAuditoria({
      acao: "excluir",
      entidade: "ordem_servico",
      entidadeId: id,
      entidadeNome: os ? `${os.clienteNome} — ${os.aparelho}` : undefined,
    })
  }

  function abrirEdicao(os) {
    setEditando(os)
    setDialogOpen(true)
  }

  const ordensFiltradas = ordens.filter(
    (o) =>
      o.clienteNome.toLowerCase().includes(busca.toLowerCase()) ||
      o.aparelho.toLowerCase().includes(busca.toLowerCase())
  )

  // Separa os "Entregue" do resto pra não misturar com as OS em andamento
  const ordensAtivas = ordensFiltradas.filter((o) => o.status !== "Entregue")
  const ordensEntregues = ordensFiltradas.filter((o) => o.status === "Entregue")

  const emAberto = ordens.filter((o) => o.status !== "Entregue" && o.status !== "Cancelado").length
  const prontosPRetirada = ordens.filter((o) => o.status === "Pronto p/ retirada").length
  const faturamentoConsertos = ordens
    .filter((o) => o.status === "Entregue")
    .reduce((acc, o) => acc + o.valorFinal, 0)

  if (carregando) {
    return <p className="text-muted-foreground">Carregando assistência...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar assistência: {erro}</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500 dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Assistência Técnica</h1>
            <p className="text-sm text-muted-foreground">Ordens de serviço e consertos em andamento</p>
          </div>
        </div>
        <OSFormDialog clientes={clientes} onAddOS={handleAddOS} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="card-glow border-border shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Em aberto</CardTitle>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-500">
              <Clock className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold dark:bg-gradient-to-r dark:from-blue-400 dark:to-violet-400 dark:bg-clip-text dark:text-transparent">
              {emAberto}
            </p>
          </CardContent>
        </Card>

        <Card className="card-glow border-border shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Prontos p/ retirada</CardTitle>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold dark:bg-gradient-to-r dark:from-emerald-400 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent">
              {prontosPRetirada}
            </p>
          </CardContent>
        </Card>

        <Card className="card-glow border-border shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Faturamento em consertos</CardTitle>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500">
              <Wallet className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent">
              R$ {faturamentoConsertos.toLocaleString("pt-BR")}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="relative w-full max-w-sm">
        <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por cliente ou aparelho..."
          className="pl-8"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ordensAtivas.map((os) => (
          <OSCard
            key={os.id}
            os={os}
            onEdit={abrirEdicao}
            onDelete={handleDeleteOS}
            onChangeStatus={handleChangeStatus}
          />
        ))}
        {ordensAtivas.length === 0 && ordensEntregues.length === 0 && (
          <p className="col-span-full text-center text-muted-foreground py-10">
            Nenhuma ordem de serviço encontrada.
          </p>
        )}
        {ordensAtivas.length === 0 && ordensEntregues.length > 0 && (
          <p className="col-span-full text-center text-muted-foreground py-6">
            Nenhuma ordem de serviço em andamento.
          </p>
        )}
      </div>

      {ordensEntregues.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">
              Entregues ({ordensEntregues.length})
            </h2>
            <div className="h-px flex-1 bg-border" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ordensEntregues.map((os) => (
              <OSCard
                key={os.id}
                os={os}
                onEdit={abrirEdicao}
                onDelete={handleDeleteOS}
                onChangeStatus={handleChangeStatus}
                esmaecido
              />
            ))}
          </div>
        </div>
      )}

      <OSFormDialog
        clientes={clientes}
        onEditOS={handleEditOS}
        osEditando={editando}
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v)
          if (!v) setEditando(null)
        }}
        trigger={<span className="hidden" />}
      />

      <PixCobrancaDialog
        venda={vendaParaCobranca}
        config={configLoja}
        onOpenChange={(v) => !v && setVendaParaCobranca(null)}
      />
    </div>
  )
}