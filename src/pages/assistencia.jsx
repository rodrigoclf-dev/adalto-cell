import { useState, useEffect } from "react"
import { useSearchParams } from "react-router-dom"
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
  CheckCircle2,
  Trash2,
  Pencil,
  Phone,
  MessageCircle,
  Link2,
  XCircle,
  Package,
  Columns3,
  LayoutList,
  ChevronDown,
  UserCog,
  CalendarClock,
  ShieldCheck,
  RotateCcw,
} from "lucide-react"
import {
  OSFormDialog,
  STATUS_LISTA,
  somaItensOS,
} from "@/components/os-form-dialog"
import { registrarSaida } from "@/lib/estoque"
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
    tecnicoId: row.tecnico_id ?? null,
    previsaoEntrega: row.previsao_entrega ?? null,
    imei: row.imei ?? "",
    senhaAparelho: row.senha_aparelho ?? "",
    acessorios: row.acessorios ?? "",
    checklist: Array.isArray(row.checklist) ? row.checklist : [],
    itens: Array.isArray(row.itens) ? row.itens : [],
    garantiaDias: row.garantia_dias ?? null,
    garantiaAte: row.garantia_ate ?? null,
    osOrigemId: row.os_origem_id ?? null,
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
    tecnico_id: os.tecnicoId ?? null,
    previsao_entrega: os.previsaoEntrega ?? null,
    imei: os.imei || null,
    senha_aparelho: os.senhaAparelho || null,
    acessorios: os.acessorios || null,
    checklist: os.checklist ?? [],
    itens: os.itens ?? [],
    garantia_dias: os.garantiaDias ?? null,
    garantia_ate: os.garantiaAte ?? null,
    os_origem_id: os.osOrigemId ?? null,
  }
}

function hojeISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function somarDias(dias) {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

const dataCurta = (iso) => (iso ? new Date(iso.slice(0, 10) + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "")

// Etapas do quadro (na ordem em que o aparelho anda pela bancada)
const ETAPAS = [
  { status: "Aguardando avaliação", curto: "Avaliação", cor: "var(--etapa-avaliacao)", Icone: Search },
  { status: "Aguardando peça", curto: "Esperando peça", cor: "var(--etapa-peca)", Icone: Package },
  { status: "Em conserto", curto: "Na bancada", cor: "var(--etapa-conserto)", Icone: Wrench },
  { status: "Pronto p/ retirada", curto: "Pronto", cor: "var(--etapa-pronto)", Icone: CheckCircle2 },
]

const CORES_EXTRAS = {
  Entregue: "var(--etapa-entregue)",
  Cancelado: "var(--etapa-cancelado)",
}

function corDaEtapa(status) {
  return (
    ETAPAS.find((e) => e.status === status)?.cor ??
    CORES_EXTRAS[status] ??
    ETAPAS[0].cor
  )
}

// Há quanto tempo a OS entrou. Fica vermelho quando está parada demais.
function tempoDaOS(os) {
  const dias = Math.max(0, Math.floor((Date.now() - new Date(os.data).getTime()) / 86400000))
  const texto = dias === 0 ? "hoje" : `${dias}d`
  const ativa = os.status !== "Entregue" && os.status !== "Cancelado"
  const limite = os.status === "Pronto p/ retirada" ? 15 : 7
  return { dias, texto, alerta: ativa && dias >= limite }
}

function somaValores(lista) {
  return lista.reduce((acc, o) => acc + (Number(o.valorOrcado) || 0), 0)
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
  nomeTecnico,
  onRetorno,
}) {
  const ativa = os.status !== "Entregue" && os.status !== "Cancelado"
  const atrasada = ativa && os.previsaoEntrega && os.previsaoEntrega < hojeISO()
  const naGarantia = os.status === "Entregue" && os.garantiaAte && os.garantiaAte >= hojeISO()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const config =
    STATUS_CONFIG[os.status] ??
    STATUS_CONFIG["Aguardando avaliação"]

  const tempo = tempoDaOS(os)

  return (
    <>
      <div
        className={`os-card space-y-2.5 ${esmaecido ? "opacity-70" : ""}`}
        style={{ "--etapa": corDaEtapa(os.status) }}
      >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-display truncate font-semibold leading-tight">
                {os.aparelho}
              </p>

              <p className="mt-0.5 truncate text-sm text-muted-foreground">
                {os.clienteNome}
              </p>
            </div>

            {(podeEditar || podeExcluir) && (
              <div className="flex shrink-0 items-center gap-0.5">
                {podeEditar && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Editar OS"
                    className="h-7 w-7 text-muted-foreground hover:bg-accent hover:text-foreground"
                    onClick={() => onEdit(os)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}

                {podeExcluir && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Excluir OS"
                    className="h-7 w-7 text-muted-foreground hover:bg-red-500/10 hover:text-red-500"
                    onClick={() => setConfirmOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            )}
          </div>

          {os.defeito && (
            <p className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">
              {os.defeito}
            </p>
          )}

          {os.clienteTelefone && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Phone className="h-3 w-3" />
              {os.clienteTelefone}
            </p>
          )}

          {(nomeTecnico || os.previsaoEntrega || os.osOrigemId || os.itens?.length > 0) && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {nomeTecnico && (
                <span className="flex items-center gap-1"><UserCog className="h-3 w-3" />{nomeTecnico}</span>
              )}
              {os.previsaoEntrega && ativa && (
                <span className={`flex items-center gap-1 ${atrasada ? "font-semibold text-red-500" : ""}`}>
                  <CalendarClock className="h-3 w-3" />
                  {atrasada ? `Atrasada (era ${dataCurta(os.previsaoEntrega)})` : `Entrega ${dataCurta(os.previsaoEntrega)}`}
                </span>
              )}
              {os.itens?.length > 0 && (
                <span className="flex items-center gap-1"><Package className="h-3 w-3" />{os.itens.length} {os.itens.length === 1 ? "item" : "itens"}</span>
              )}
              {os.osOrigemId && (
                <span className="flex items-center gap-1 font-medium text-amber-500"><RotateCcw className="h-3 w-3" />Garantia da OS #{os.osOrigemId}</span>
              )}
            </div>
          )}

          {os.status === "Entregue" && os.garantiaAte && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className={`flex items-center gap-1 ${naGarantia ? "text-emerald-500" : "text-muted-foreground"}`}>
                <ShieldCheck className="h-3.5 w-3.5" />
                {naGarantia ? `Na garantia até ${dataCurta(os.garantiaAte)}` : `Garantia acabou em ${dataCurta(os.garantiaAte)}`}
              </span>
              {naGarantia && onRetorno && podeEditar && (
                <button type="button" className="font-semibold text-primary hover:underline" onClick={() => onRetorno(os)}>
                  Voltou com defeito
                </button>
              )}
            </div>
          )}

          {os.orcamentoResposta && os.status !== "Entregue" && (
            <p className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold ${os.orcamentoResposta === "aprovado" ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-500"}`}>
              {os.orcamentoResposta === "aprovado" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
              Cliente {os.orcamentoResposta === "aprovado" ? "aprovou" : "recusou"} o orçamento pelo celular
            </p>
          )}

          {os.rastreio && os.status !== "Entregue" && os.status !== "Cancelado" && (
            <div className="flex gap-2">
              {zapAcompanhamento(os) && (
                <a href={zapAcompanhamento(os)} target="_blank" rel="noreferrer"
                  className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500/10 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/20">
                  <MessageCircle className="h-3.5 w-3.5" /> Mandar acompanhamento
                </a>
              )}
              <button type="button" title="Copiar link de acompanhamento"
                onClick={() => navigator.clipboard?.writeText(linkRastreio(os.rastreio))}
                className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
                <Link2 className="h-3.5 w-3.5" /> Link
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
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
                className={`h-7 w-auto max-w-[9.5rem] gap-1 rounded-full border px-2.5 text-xs ${config.classes}`}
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

            <div className="flex shrink-0 items-center gap-2">
              <span
                className="os-tempo"
                data-alerta={tempo.alerta || undefined}
                title={`Entrou em ${formatarData(os.data)}`}
              >
                {tempo.texto}
              </span>

              <p className="font-mono-num text-sm font-semibold">
                R$ {(os.status === "Entregue"
                  ? os.valorFinal
                  : os.valorOrcado
                ).toLocaleString("pt-BR")}
              </p>
            </div>
          </div>
      </div>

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
  const { operador, equipe = [] } = useOperador()
  const nomeDoTecnico = (id) => (id ? equipe.find((m) => m.usuario_id === id)?.nome_exibicao ?? null : null)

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
  const [visao, setVisao] = useState(
    () => localStorage.getItem("os-visao") || "quadro"
  )
  const [etapaFiltro, setEtapaFiltro] = useState(null)
  const [produtosOS, setProdutosOS] = useState([])
  const [servicosOS, setServicosOS] = useState([])
  const [verTodasEntregues, setVerTodasEntregues] = useState(false)

  function trocarVisao(nova) {
    setVisao(nova)
    localStorage.setItem("os-visao", nova)
  }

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
      produtosRes,
      servicosRes,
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
          "nome_loja, cidade, chave_pix, garantia_padrao_dias"
        )
        .eq("empresa_id", empresaId)
        .maybeSingle(),

      supabase
        .from("produtos")
        .select("id, nome, modelo, preco, preco_custo, estoque")
        .order("nome"),

      supabase
        .from("servicos")
        .select("id, nome, preco")
        .order("nome"),
    ])

    setProdutosOS(
      (produtosRes.data ?? []).map((p) => ({
        id: p.id,
        nome: p.nome,
        modelo: p.modelo,
        preco: Number(p.preco) || 0,
        precoCusto: Number(p.preco_custo) || 0,
        estoque: p.estoque,
      }))
    )
    setServicosOS(
      (servicosRes.data ?? []).map((s) => ({ id: s.id, nome: s.nome, preco: Number(s.preco) || 0 }))
    )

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
        garantiaDias: configRes.data.garantia_padrao_dias ?? 90,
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
            // Garantia começa a contar na entrega.
            garantiaAte:
              osAtualizada.garantiaDias > 0
                ? somarDias(osAtualizada.garantiaDias)
                : null,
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

    // Pacote 5: com peças/serviços lançados na OS, cada um vira um item da
    // venda (peças saem do estoque). Sem itens, continua como antes: um item só.
    const itensOS = (os.itens ?? []).filter((i) => i.nome && Number(i.quantidade) > 0)
    const somaOS = somaItensOS(itensOS)
    const sobra = Math.round((Number(os.valorFinal) - somaOS) * 100) / 100
    // Cobrou menos que a soma: abaixa tudo na mesma proporção (desconto).
    const fator = somaOS > 0 && sobra < 0 ? Number(os.valorFinal) / somaOS : 1
    const linhasVenda = itensOS.length
      ? itensOS.map((i) => ({
          produtoId: i.tipo === "peca" ? i.produtoId : null,
          // Serviço/descrição livre ficam como "Conserto - aparelho: ..." pra Agenda e
          // Vendas continuarem reconhecendo a venda como conserto.
          nome: i.tipo === "peca" ? i.nome : `Conserto - ${os.aparelho}: ${i.nome}`,
          preco: Math.round(Number(i.preco) * fator * 100) / 100,
          custoUnitario: i.tipo === "peca" ? Number(i.custo) || 0 : 0,
          quantidade: Number(i.quantidade),
        })).concat(
          // Cobrou mais que a soma: a diferença vira mão de obra do conserto.
          sobra > 0
            ? [{ produtoId: null, nome: `Conserto - ${os.aparelho}`, preco: sobra, custoUnitario: 0, quantidade: 1 }]
            : []
        )
      : [
          {
            produtoId: null,
            nome: `Conserto - ${os.aparelho}`,
            preco: os.valorFinal,
            custoUnitario: os.valorOrcado,
            quantidade: 1,
          },
        ]

    const { error: erroItem } =
      await supabase
        .from("venda_itens")
        .insert(
          linhasVenda.map((l) => ({
            venda_id: vendaCriada.id,
            produto_id: l.produtoId,
            nome_produto: l.nome,
            preco_unitario: l.preco,
            custo_unitario: l.custoUnitario,
            quantidade: l.quantidade,
            empresa_id: empresaId,
          }))
        )

    if (erroItem) {
      alert(
        "Venda criada, mas houve erro ao salvar o item do conserto: " +
          erroItem.message
      )
    }

    const errosEstoque = []
    for (const l of linhasVenda) {
      if (!l.produtoId) continue
      const { error: e } = await registrarSaida({
        produtoId: l.produtoId,
        quantidade: l.quantidade,
        origemTipo: "venda",
        origemId: vendaCriada.id,
        observacao: `Peça usada na OS #${os.id}`,
      })
      if (e) errosEstoque.push(`${l.nome}: ${e}`)
    }
    if (errosEstoque.length) {
      alert("Venda criada, mas não deu pra tirar do estoque:\n" + errosEstoque.join("\n"))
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
          itens: linhasVenda,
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
      itens: linhasVenda.map((l) => ({ nome: l.nome, preco: l.preco, quantidade: l.quantidade })),
      data:
        vendaCriada.criado_em,
    })
  }

  // Cliente voltou com defeito dentro da garantia: abre uma OS nova ligada à antiga, sem cobrar.
  async function handleRetornoGarantia(os) {
    if (!confirm(`Abrir uma OS de garantia pro ${os.aparelho} de ${os.clienteNome}? Ela começa sem valor.`)) return
    await handleAddOS({
      clienteId: os.clienteId,
      clienteNome: os.clienteNome,
      clienteTelefone: os.clienteTelefone,
      aparelho: os.aparelho,
      defeito: `Retorno em garantia da OS #${os.id}. Defeito: `,
      observacoes: null,
      valorOrcado: 0,
      valorFinal: 0,
      status: "Aguardando avaliação",
      tecnicoId: os.tecnicoId,
      imei: os.imei,
      senhaAparelho: os.senhaAparelho,
      checklist: [],
      itens: [],
      garantiaDias: 0,
      osOrigemId: os.id,
    })
    registrarAuditoria({
      acao: "garantia",
      entidade: "ordem_servico",
      entidadeId: os.id,
      entidadeNome: `Retorno em garantia — ${os.clienteNome} — ${os.aparelho}`,
      empresaId,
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
      <div className="lg-canvas space-y-6" aria-busy="true">
        <p className="text-sm text-muted-foreground">Carregando assistência...</p>
        <div className="os-pipeline">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-[1.25rem] bg-muted/60" />
          ))}
        </div>
      </div>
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

  const cartao = (os, extra = {}) => (
    <OSCard
      key={os.id}
      os={os}
      onEdit={abrirEdicao}
      onDelete={handleDeleteOS}
      onChangeStatus={handleChangeStatus}
      podeEditar={podeEditar}
      podeExcluir={podeExcluir}
      podeEntregar={podeEntregar}
      nomeTecnico={nomeDoTecnico(os.tecnicoId)}
      onRetorno={handleRetornoGarantia}
      {...extra}
    />
  )

  // Colunas do quadro: as 4 etapas + Cancelado (só se tiver alguma).
  // OS com status antigo/desconhecido cai na primeira coluna.
  const conhecidos = new Set([...ETAPAS.map((e) => e.status), "Entregue", "Cancelado"])
  const colunas = ETAPAS.map((etapa, i) => ({
    ...etapa,
    itens: ordensAtivas.filter(
      (o) => o.status === etapa.status || (i === 0 && !conhecidos.has(o.status))
    ),
  }))
  const cancelados = ordensAtivas.filter((o) => o.status === "Cancelado")
  if (cancelados.length > 0) {
    colunas.push({ status: "Cancelado", curto: "Cancelado", cor: CORES_EXTRAS.Cancelado, Icone: XCircle, itens: cancelados })
  }

  const contagem = Object.fromEntries(
    ETAPAS.map((e) => [e.status, ordens.filter((o) => o.status === e.status).length])
  )
  const paradas = ordens.filter((o) => tempoDaOS(o).alerta).length

  const listaAtivas = etapaFiltro
    ? ordensAtivas.filter((o) => o.status === etapaFiltro)
    : ordensAtivas
  const entreguesVisiveis = verTodasEntregues
    ? ordensEntregues
    : ordensEntregues.slice(0, 6)

  return (
    <div className="lg-canvas space-y-6">
      <div className="flex flex-col justify-between gap-4 animate-in fade-in-0 slide-in-from-bottom-2 duration-500 sm:flex-row sm:items-end">
        <div>
          <p className="lg-eyebrow">Bancada</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
            Assistência
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {emAberto === 0
              ? "Nenhum aparelho na bancada agora."
              : `${emAberto} ${emAberto === 1 ? "aparelho" : "aparelhos"} na bancada${paradas > 0 ? ` · ${paradas} parado${paradas === 1 ? "" : "s"} há muito tempo` : ""}.`}
          </p>
        </div>

        <OSFormDialog
          clientes={clientes}
          produtos={produtosOS}
          servicos={servicosOS}
          equipe={equipe}
          garantiaPadrao={configLoja?.garantiaDias ?? 90}
          onAddOS={handleAddOS}
        />
      </div>

      {/* Etapas: número grande por etapa (clica pra destacar) + faturamento */}
      <div className="os-pipeline">
        {ETAPAS.map((etapa) => {
          const ativo = etapaFiltro === etapa.status
          return (
            <button
              key={etapa.status}
              type="button"
              className="os-stage"
              data-ativo={ativo}
              style={{ "--etapa": etapa.cor }}
              onClick={() => setEtapaFiltro(ativo ? null : etapa.status)}
              title={ativo ? "Mostrar todas" : `Destacar ${etapa.curto}`}
            >
              <span className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                {etapa.curto}
                <etapa.Icone className="h-4 w-4" style={{ color: etapa.cor }} />
              </span>
              <span className="os-stage-num mt-3 block">
                {contagem[etapa.status]}
              </span>
            </button>
          )
        })}

        <div className="os-stage os-stage--total">
          <span className="text-xs font-semibold text-muted-foreground">
            Faturado em consertos
          </span>
          <span className="os-stage-num mt-3 block font-mono-num">
            <small>R$</small> {faturamentoConsertos.toLocaleString("pt-BR")}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            placeholder="Buscar por cliente ou aparelho..."
            className="h-10 rounded-xl pl-9"
            value={busca}
            onChange={(e) =>
              setBusca(e.target.value)
            }
          />
        </div>

        <div className="os-toggle" role="tablist" aria-label="Jeito de ver">
          <button type="button" role="tab" aria-selected={visao === "quadro"} onClick={() => trocarVisao("quadro")}>
            <Columns3 className="h-4 w-4" /> Quadro
          </button>
          <button type="button" role="tab" aria-selected={visao === "lista"} onClick={() => trocarVisao("lista")}>
            <LayoutList className="h-4 w-4" /> Lista
          </button>
        </div>
      </div>

      {ordensAtivas.length === 0 && (
        <div className="lg-solid py-12 text-center">
          <Wrench className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <p className="mt-3 text-sm text-muted-foreground">
            {ordensEntregues.length === 0
              ? "Nenhuma ordem de serviço encontrada."
              : "Nenhuma ordem de serviço em andamento."}
          </p>
        </div>
      )}

      {ordensAtivas.length > 0 && visao === "quadro" && (
        <div className="os-board">
          {colunas.map((col) => (
            <section
              key={col.status}
              className="os-col"
              data-apagada={etapaFiltro && etapaFiltro !== col.status ? "true" : undefined}
              style={{ "--etapa": col.cor }}
            >
              <header className="os-col-head">
                <span className="os-col-dot" />
                <span className="truncate font-semibold">{col.curto}</span>
                <span className="os-col-count">{col.itens.length}</span>
                {col.itens.length > 0 && (
                  <span className="ml-auto font-mono-num text-xs text-muted-foreground">
                    R$ {somaValores(col.itens).toLocaleString("pt-BR")}
                  </span>
                )}
              </header>

              {col.itens.map((os) => cartao(os))}

              {col.itens.length === 0 && (
                <p className="os-col-vazia">Nada aqui</p>
              )}
            </section>
          ))}
        </div>
      )}

      {ordensAtivas.length > 0 && visao === "lista" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listaAtivas.map((os) => cartao(os))}
          {listaAtivas.length === 0 && (
            <p className="col-span-full py-6 text-center text-sm text-muted-foreground">
              Nenhuma OS nessa etapa.
            </p>
          )}
        </div>
      )}

      {ordensEntregues.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-3">
            <h2 className="whitespace-nowrap text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Entregues ({ordensEntregues.length})
            </h2>

            <div className="h-px flex-1 bg-border" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {entreguesVisiveis.map((os) => cartao(os, { esmaecido: true }))}
          </div>

          {ordensEntregues.length > 6 && (
            <div className="flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-muted-foreground"
                onClick={() => setVerTodasEntregues((v) => !v)}
              >
                <ChevronDown className={`h-4 w-4 transition-transform ${verTodasEntregues ? "rotate-180" : ""}`} />
                {verTodasEntregues ? "Mostrar menos" : `Mostrar todas (${ordensEntregues.length})`}
              </Button>
            </div>
          )}
        </div>
      )}

      <OSFormDialog
        clientes={clientes}
        produtos={produtosOS}
        servicos={servicosOS}
        equipe={equipe}
        garantiaPadrao={configLoja?.garantiaDias ?? 90}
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
