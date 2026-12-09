import { useState, useEffect } from "react"
import { useSearchParams } from "react-router-dom"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Search,
  Wrench,
  Clock,
  CheckCircle2,
  Wallet,
  Trash2,
  Pencil,
  Phone,
  MessageCircle,
  Link2,
  XCircle,
} from "lucide-react"
import {
  OSFormDialog,
  STATUS_LISTA,
} from "@/components/os-form-dialog"
import { PixCobrancaDialog } from "@/components/pix-cobranca-dialog"
import { supabase } from "@/lib/supabase"
import { registrarAuditoria } from "@/lib/auditoria"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { temPermissao } from "@/lib/permissoes"
import { linkRastreio, zapAcompanhamento } from "@/lib/rastreio"
import { criarLancamentoAutomatico } from "@/lib/financeiro"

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
  "Aguardando avaliação": {
    classes:
      "bg-slate-500/10 text-slate-400 border-slate-500/20",
  },
  "Aguardando peça": {
    classes:
      "bg-amber-500/10 text-amber-400 border-amber-500/20",
  },
  "Em conserto": {
    classes:
      "bg-blue-500/10 text-blue-400 border-blue-500/20",
  },
  "Pronto p/ retirada": {
    classes:
      "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  },
  Entregue: {
    classes:
      "bg-violet-500/10 text-violet-400 border-violet-500/20",
  },
  Cancelado: {
    classes:
      "bg-red-500/10 text-red-400 border-red-500/20",
  },
}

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
    rastreio: row.rastreio,
    orcamentoResposta: row.orcamento_resposta,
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
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  })
}

function OSCard({
  os,
  onEdit,
  onDelete,
  onChangeStatus,
  podeEditar,
  podeExcluir,
  podeEntregar,
  esmaecido = false,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)

  const config =
    STATUS_CONFIG[os.status] ??
    STATUS_CONFIG["Aguardando avaliação"]

  return (
    <>
      <Card
        className={`card-glow border-border shadow-md ${
          esmaecido ? "opacity-75" : ""
        }`}
      >
        <CardContent className="pt-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold truncate">
                {os.aparelho}
              </p>

              <p className="text-sm text-muted-foreground truncate">
                {os.clienteNome}
              </p>

              {os.clienteTelefone && (
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                  <Phone className="h-3 w-3" />
                  {os.clienteTelefone}
                </p>
              )}
            </div>

            {(podeEditar || podeExcluir) && (
              <div className="flex items-center gap-1 shrink-0">
                {podeEditar && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10"
                    onClick={() => onEdit(os)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}

                {podeExcluir && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                    onClick={() => setConfirmOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            )}
          </div>

          <p className="text-sm text-muted-foreground line-clamp-2">
            {os.defeito}
          </p>

          {os.orcamentoResposta && os.status !== "Entregue" && (
            <p className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${os.orcamentoResposta === "aprovado" ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-500"}`}>
              {os.orcamentoResposta === "aprovado" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
              Cliente {os.orcamentoResposta === "aprovado" ? "aprovou" : "recusou"} o orçamento pelo celular
            </p>
          )}

          {os.rastreio && os.status !== "Entregue" && os.status !== "Cancelado" && (
            <div className="flex gap-2">
              {zapAcompanhamento(os) && (
                <a href={zapAcompanhamento(os)} target="_blank" rel="noreferrer"
                  className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-500/10 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/20">
                  <MessageCircle className="h-3.5 w-3.5" /> Mandar acompanhamento
                </a>
              )}
              <button type="button" title="Copiar link de acompanhamento"
                onClick={() => navigator.clipboard?.writeText(linkRastreio(os.rastreio))}
                className="flex h-8 items-center justify-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
                <Link2 className="h-3.5 w-3.5" /> Link
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <Select
              value={os.status}
              onValueChange={(novoStatus) => {
                if (
                  novoStatus === "Entregue" &&
                  !podeEntregar
                ) {
                  return
                }

                onChangeStatus(os, novoStatus)
              }}
              disabled={!podeEditar}
            >
              <SelectTrigger
                className={`h-7 w-auto text-xs border rounded-full px-3 gap-1 ${config.classes}`}
              >
                <SelectValue />
              </SelectTrigger>

              <SelectContent>
                {STATUS_LISTA
                  .filter(
                    (s) =>
                      s !== "Entregue" || podeEntregar
                  )
                  .map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>

            <div className="text-right shrink-0">
              <p className="text-xs text-muted-foreground">
                {formatarData(os.data)}
              </p>

              <p className="text-sm font-semibold">
                R${" "}
                {(os.status === "Entregue"
                  ? os.valorFinal
                  : os.valorOrcado
                ).toLocaleString("pt-BR")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <AlertDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Excluir ordem de serviço?
            </AlertDialogTitle>

            <AlertDialogDescription>
              Tem certeza que quer excluir a OS de "
              {os.clienteNome}" ({os.aparelho})? Essa ação não
              pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel>
              Cancelar
            </AlertDialogCancel>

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

export function Assistencia({
  clientes,
  setClientes,
  vendas,
  setVendas,
}) {
  const { empresaId } = useEmpresa()
  const { operador } = useOperador()

  const podeEditar = temPermissao(
    operador?.papel,
    "assistencia",
    "editar"
  )

  const podeExcluir = temPermissao(
    operador?.papel,
    "assistencia",
    "excluir"
  )

  const podeEntregar = ["Dono", "Gerente"].includes(
    operador?.papel
  )

  const [ordens, setOrdens] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [editando, setEditando] = useState(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [configLoja, setConfigLoja] = useState(null)
  const [vendaParaCobranca, setVendaParaCobranca] =
    useState(null)
  const [searchParams] = useSearchParams()

  useEffect(() => {
    carregarTudo()
  }, [empresaId])

  // Preenche a busca quando se chega aqui a partir de um resultado da
  // busca global do topbar (/assistencia?q=...).
  useEffect(() => {
    const q = searchParams.get("q")
    if (q) setBusca(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function carregarTudo() {
    setCarregando(true)

    if (!empresaId) {
      setCarregando(false)
      return
    }

    const [
      clientesRes,
      ordensRes,
      configRes,
    ] = await Promise.all([
      supabase.from("clientes").select("*"),

      supabase
        .from("ordens_servico")
        .select("*")
        .order("criado_em", {
          ascending: false,
        }),

      supabase
        .from("configuracoes")
        .select(
          "nome_loja, cidade, chave_pix"
        )
        .eq("empresa_id", empresaId)
        .maybeSingle(),
    ])

    if (
      clientesRes.error ||
      ordensRes.error
    ) {
      setErro(
        clientesRes.error?.message ??
          ordensRes.error?.message
      )
      setCarregando(false)
      return
    }

    setClientes(
      clientesRes.data.map(clienteParaFront)
    )

    setOrdens(
      ordensRes.data.map(paraFront)
    )

    if (!configRes.error && configRes.data) {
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
      alert(
        "Empresa não identificada. Faça login novamente."
      )
      return
    }

    if (!temPermissao(operador?.papel, "assistencia", "criar")) {
      alert(
        "Seu cargo não permite criar ordens de serviço."
      )
      return
    }

    const { data, error } = await supabase
      .from("ordens_servico")
      .insert({
        ...paraBanco(novaOS),
        empresa_id: empresaId,
      })
      .select()
      .single()

    if (error) {
      alert("Erro ao abrir OS: " + error.message)
      return
    }

    setOrdens((prev) => [
      paraFront(data),
      ...prev,
    ])
  }

  async function handleEditOS(osAtualizada) {
    const osAnterior = ordens.find(
      (o) => o.id === osAtualizada.id
    )

    if (!podeEditar) {
      alert(
        "Seu cargo não permite editar ordens de serviço."
      )
      return
    }

    if (
      osAnterior &&
      osAnterior.status !== "Entregue" &&
      osAtualizada.status === "Entregue" &&
      !podeEntregar
    ) {
      alert(
        "Apenas Dono ou Gerente podem marcar uma OS como Entregue."
      )
      return
    }

    const viroEntregueAgora =
      osAnterior &&
      osAnterior.status !== "Entregue" &&
      osAtualizada.status === "Entregue"

    const valorCobrado = viroEntregueAgora
      ? osAtualizada.valorFinal ||
        osAtualizada.valorOrcado
      : osAtualizada.valorFinal

    const dadosParaSalvar =
      viroEntregueAgora
        ? {
            ...osAtualizada,
            valorFinal: valorCobrado,
            entregueEm:
              new Date().toISOString(),
          }
        : osAtualizada

    const { data, error } = await supabase
      .from("ordens_servico")
      .update(
        paraBanco(dadosParaSalvar)
      )
      .eq("id", osAtualizada.id)
      .select()
      .single()

    if (error) {
      alert(
        "Erro ao editar OS: " +
          error.message
      )
      return
    }

    const osSalva = paraFront(data)

    setOrdens((prev) =>
      prev.map((o) =>
        o.id === data.id
          ? osSalva
          : o
      )
    )

    setEditando(null)

    if (viroEntregueAgora) {
      await registrarVendaDoConserto(
        osSalva
      )
    }
  }

  async function registrarVendaDoConserto(os) {
    if (!empresaId) {
      alert(
        "Empresa não identificada. Faça login novamente."
      )
      return false
    }

    if (
      !["Dono", "Gerente"].includes(
        operador?.papel
      )
    ) {
      alert(
        "Apenas Dono ou Gerente podem gerar a venda de um conserto."
      )
      return false
    }

    let clienteIdParaVenda =
      os.clienteId

    if (!clienteIdParaVenda) {
      const clienteAvulso =
        clientes.find(
          (c) =>
            c.nome
              .trim()
              .toLowerCase() ===
            NOME_CLIENTE_AVULSO.toLowerCase()
        )

      clienteIdParaVenda =
        clienteAvulso?.id ?? null

      if (!clienteIdParaVenda) {
        alert(
          `Conserto marcado como entregue, mas não encontrei um cliente "${NOME_CLIENTE_AVULSO}" cadastrado pra registrar a venda avulsa. Cadastre um cliente com esse nome na aba Clientes.`
        )
        return false
      }
    }

    const {
      data: vendaCriada,
      error: erroVenda,
    } = await supabase
      .from("vendas")
      .insert({
        cliente_id:
          clienteIdParaVenda,
        total: os.valorFinal,
        empresa_id: empresaId,
      })
      .select()
      .single()

    if (erroVenda) {
      alert(
        "Conserto marcado como entregue, mas houve erro ao gerar a venda: " +
          erroVenda.message
      )
      return false
    }

    const { error: erroItem } =
      await supabase
        .from("venda_itens")
        .insert({
          venda_id: vendaCriada.id,
          produto_id: null,
          nome_produto:
            `Conserto - ${os.aparelho}`,
          preco_unitario:
            os.valorFinal,
          custo_unitario:
            os.valorOrcado,
          quantidade: 1,
          empresa_id: empresaId,
        })

    if (erroItem) {
      alert(
        "Venda criada, mas houve erro ao salvar o item do conserto: " +
          erroItem.message
      )
    }

    // Receita no Financeiro (antes o conserto entregue não aparecia lá).
    const { error: erroFinanceiro } = await criarLancamentoAutomatico({
      empresaId,
      tipo: "receita",
      descricao: `Conserto #${os.id} — ${os.aparelho}${os.clienteNome ? " — " + os.clienteNome : ""}`,
      valor: Number(os.valorFinal),
      categoria: "Assistência",
      status: "Pago",
      origemTipo: "venda",
      origemId: vendaCriada.id,
    })
    if (erroFinanceiro) console.error("Erro ao gerar receita do conserto:", erroFinanceiro)

    const cliente = clientes.find(
      (c) =>
        c.id === clienteIdParaVenda
    )

    const novoTotalCompras =
      (cliente?.totalCompras ?? 0) +
      os.valorFinal

    await supabase
      .from("clientes")
      .update({
        total_compras:
          novoTotalCompras,
      })
      .eq(
        "id",
        clienteIdParaVenda
      )

    setClientes((prev) =>
      prev.map((c) =>
        c.id === clienteIdParaVenda
          ? {
              ...c,
              totalCompras:
                novoTotalCompras,
            }
          : c
      )
    )

    if (setVendas) {
      setVendas((prev) => [
        {
          id: vendaCriada.id,
          clienteId:
            clienteIdParaVenda,
          clienteNome:
            cliente?.nome ??
            os.clienteNome,
          itens: [
            {
              produtoId: null,
              nome:
                `Conserto - ${os.aparelho}`,
              preco:
                os.valorFinal,
              custoUnitario:
                os.valorOrcado,
              quantidade: 1,
            },
          ],
          total: Number(
            vendaCriada.total
          ),
          data:
            vendaCriada.criado_em,
        },
        ...prev,
      ])
    }

    setVendaParaCobranca({
      id: vendaCriada.id,
      total: Number(
        vendaCriada.total
      ),
      clienteNome:
        cliente?.nome ??
        os.clienteNome,
      telefone:
        cliente?.telefone ??
        os.clienteTelefone,
      itens: [
        {
          nome:
            `Conserto - ${os.aparelho}`,
          preco:
            os.valorFinal,
          quantidade: 1,
        },
      ],
      data:
        vendaCriada.criado_em,
    })
  }

  async function handleChangeStatus(
    os,
    novoStatus
  ) {
    if (!podeEditar) {
      alert(
        "Seu cargo não permite alterar o status da OS."
      )
      return
    }

    if (
      novoStatus === "Entregue" &&
      !podeEntregar
    ) {
      alert(
        "Apenas Dono ou Gerente podem marcar uma OS como Entregue."
      )
      return
    }

    await handleEditOS({
      ...os,
      status: novoStatus,
    })

    registrarAuditoria({
      acao: "status",
      entidade: "ordem_servico",
      entidadeId: os.id,
      entidadeNome:
        `${os.clienteNome} — ${os.aparelho}`,
      alteracoes: {
        status: {
          de: os.status,
          para: novoStatus,
        },
      },
    })
  }

  async function handleDeleteOS(id) {
    if (!podeExcluir) {
      alert(
        "Seu cargo não permite excluir ordens de serviço."
      )
      return
    }

    const os = ordens.find(
      (o) => o.id === id
    )

    const { error } =
      await supabase
        .from("ordens_servico")
        .delete()
        .eq("id", id)

    if (error) {
      alert(
        "Erro ao excluir OS: " +
          error.message
      )
      return
    }

    setOrdens((prev) =>
      prev.filter(
        (o) => o.id !== id
      )
    )

    registrarAuditoria({
      acao: "excluir",
      entidade: "ordem_servico",
      entidadeId: id,
      entidadeNome: os
        ? `${os.clienteNome} — ${os.aparelho}`
        : undefined,
    })
  }

  function abrirEdicao(os) {
    if (!podeEditar) {
      alert(
        "Seu cargo não permite editar ordens de serviço."
      )
      return
    }

    setEditando(os)
    setDialogOpen(true)
  }

  const ordensFiltradas =
    ordens.filter(
      (o) =>
        o.clienteNome
          .toLowerCase()
          .includes(
            busca.toLowerCase()
          ) ||
        o.aparelho
          .toLowerCase()
          .includes(
            busca.toLowerCase()
          )
    )

  const ordensAtivas =
    ordensFiltradas.filter(
      (o) =>
        o.status !== "Entregue"
    )

  const ordensEntregues =
    ordensFiltradas.filter(
      (o) =>
        o.status === "Entregue"
    )

  const emAberto =
    ordens.filter(
      (o) =>
        o.status !== "Entregue" &&
        o.status !== "Cancelado"
    ).length

  const prontosPRetirada =
    ordens.filter(
      (o) =>
        o.status ===
        "Pronto p/ retirada"
    ).length

  const faturamentoConsertos =
    ordens
      .filter(
        (o) =>
          o.status === "Entregue"
      )
      .reduce(
        (acc, o) =>
          acc + o.valorFinal,
        0
      )

  if (carregando) {
    return (
      <p className="text-muted-foreground">
        Carregando assistência...
      </p>
    )
  }

  if (erro) {
    return (
      <p className="text-red-500">
        Erro ao carregar assistência:{" "}
        {erro}
      </p>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500 dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]">
            <Wrench className="h-5 w-5" />
          </div>

          <div>
            <h1 className="text-2xl font-bold">
              Assistência Técnica
            </h1>

            <p className="text-sm text-muted-foreground">
              Ordens de serviço e consertos em andamento
            </p>
          </div>
        </div>

        <OSFormDialog
          clientes={clientes}
          onAddOS={handleAddOS}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-3">
        <Card className="card-glow border-border shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium leading-snug text-muted-foreground sm:text-sm">
              Em aberto
            </CardTitle>

            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-10 bg-blue-500/10 text-blue-500">
              <Clock className="h-5 w-5" />
            </div>
          </CardHeader>

          <CardContent>
            <p className="text-xl font-bold sm:text-3xl dark:bg-gradient-to-r dark:from-blue-400 dark:to-violet-400 dark:bg-clip-text dark:text-transparent">
              {emAberto}
            </p>
          </CardContent>
        </Card>

        <Card className="card-glow border-border shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium leading-snug text-muted-foreground sm:text-sm">
              Prontos p/ retirada
            </CardTitle>

            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-10 bg-emerald-500/10 text-emerald-500">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardHeader>

          <CardContent>
            <p className="text-xl font-bold sm:text-3xl dark:bg-gradient-to-r dark:from-emerald-400 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent">
              {prontosPRetirada}
            </p>
          </CardContent>
        </Card>

        <Card className="card-glow border-border shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium leading-snug text-muted-foreground sm:text-sm">
              Faturamento em consertos
            </CardTitle>

            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-10 bg-violet-500/10 text-violet-500">
              <Wallet className="h-5 w-5" />
            </div>
          </CardHeader>

          <CardContent>
            <p className="text-xl font-bold sm:text-3xl dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent">
              R${" "}
              {faturamentoConsertos.toLocaleString(
                "pt-BR"
              )}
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
          onChange={(e) =>
            setBusca(e.target.value)
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ordensAtivas.map((os) => (
          <OSCard
            key={os.id}
            os={os}
            onEdit={abrirEdicao}
            onDelete={handleDeleteOS}
            onChangeStatus={
              handleChangeStatus
            }
            podeEditar={podeEditar}
            podeExcluir={podeExcluir}
            podeEntregar={podeEntregar}
          />
        ))}

        {ordensAtivas.length === 0 &&
          ordensEntregues.length === 0 && (
            <p className="col-span-full text-center text-muted-foreground py-10">
              Nenhuma ordem de serviço encontrada.
            </p>
          )}

        {ordensAtivas.length === 0 &&
          ordensEntregues.length > 0 && (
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
                onChangeStatus={
                  handleChangeStatus
                }
                podeEditar={podeEditar}
                podeExcluir={podeExcluir}
                podeEntregar={podeEntregar}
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

          if (!v) {
            setEditando(null)
          }
        }}
        trigger={
          <span className="hidden" />
        }
      />

      <PixCobrancaDialog
        venda={vendaParaCobranca}
        config={configLoja}
        onOpenChange={(v) => {
          if (!v) {
            setVendaParaCobranca(null)
          }
        }}
      />
    </div>
  )
}
