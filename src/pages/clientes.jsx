import { carregarVendasCompletas } from "@/lib/vendas"
import { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Search, Users, MapPin, MoreVertical, Phone, Mail, Pencil, Trash2, Crown, MessageCircle, Radar, ArrowUpDown, Calendar } from "lucide-react"
import { ClientFormDialog } from "@/components/client-form-dialog"
import { supabase } from "@/lib/supabase"
import { linkWhatsApp } from "@/lib/whatsapp"
import { registrarAuditoria } from "@/lib/auditoria"
import { useEmpresa } from "@/contexts/empresa-context"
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

// Converte uma linha do Supabase (snake_case) pro formato usado no front (camelCase)
function paraFront(row) {
  return {
    id: row.id,
    nome: row.nome,
    telefone: row.telefone,
    email: row.email,
    cidade: row.cidade,
    tipo: row.tipo ?? "cadastrado",
    totalCompras: Number(row.total_compras),
    listaPrecoId: row.lista_preco_id ?? null,
  }
}

// Converte um cliente do front pro formato de colunas do Supabase
function paraBanco(cliente) {
  return {
    nome: cliente.nome,
    telefone: cliente.telefone,
    email: cliente.email,
    cidade: cliente.cidade,
    tipo: cliente.tipo ?? "cadastrado",
    total_compras: cliente.totalCompras ?? 0,
    lista_preco_id: cliente.listaPrecoId ?? null,
  }
}

export function iniciais(nome) {
  const partes = nome.trim().split(" ")
  const primeira = partes[0]?.[0] ?? ""
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ""
  return (primeira + ultima).toUpperCase()
}

export function formatarData(iso) {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function tierDe(totalCompras) {
  if (totalCompras === 0)
    return { label: "Novo", cor: "#94a3b8", bg: "bg-slate-500/10", text: "text-slate-400", border: "border-slate-500/20" }
  if (totalCompras < 1000)
    return { label: "Bronze", cor: "#f59e0b", bg: "bg-amber-500/10", text: "text-amber-400", border: "border-amber-500/20" }
  if (totalCompras < 3000)
    return { label: "Prata", cor: "#22d3ee", bg: "bg-cyan-500/10", text: "text-cyan-400", border: "border-cyan-500/20" }
  return { label: "Ouro", cor: "#a78bfa", bg: "bg-violet-500/10", text: "text-violet-400", border: "border-violet-500/20" }
}

function diasEntre(a, b) {
  return Math.floor((b - a) / (1000 * 60 * 60 * 24))
}

export function primeiroNome(nome) {
  return nome?.trim().split(" ")[0] ?? ""
}

// Em vez de usar um prazo fixo igual pra todo mundo (ex: "30 dias sem comprar
// = sumiu"), compara a última compra com o RITMO PRÓPRIO daquele cliente —
// alguém que compra a cada 10 dias e some por 25 já é um alerta forte,
// enquanto alguém que compra a cada 90 dias e some por 25 é normal.
// Quem tem só 1 compra usa um intervalo de referência padrão (30 dias).
export function analisarRetorno(vendasDoCliente, hoje = new Date()) {
  if (!vendasDoCliente || vendasDoCliente.length === 0) {
    return { nivel: "sem-compras", label: "Nunca comprou", cor: "#94a3b8", bg: "bg-slate-500/10", text: "text-slate-400", border: "border-slate-500/20", diasDesdeUltima: null, intervaloMedio: null, ultimaData: null, ultimosItens: null }
  }

  const ordenadas = vendasDoCliente.slice().sort((a, b) => new Date(a.data) - new Date(b.data))
  const ultimaData = new Date(ordenadas[ordenadas.length - 1].data)
  const diasDesdeUltima = diasEntre(ultimaData, hoje)
  const ultimosItens = ordenadas[ordenadas.length - 1].itens

  let intervaloMedio = null
  if (ordenadas.length >= 2) {
    const primeira = new Date(ordenadas[0].data)
    intervaloMedio = diasEntre(primeira, ultimaData) / (ordenadas.length - 1)
  }

  const referencia = intervaloMedio && intervaloMedio >= 3 ? intervaloMedio : 30
  const razao = diasDesdeUltima / referencia

  if (razao <= 1)
    return { nivel: "ativo", label: "Ativo", cor: "#22c55e", bg: "bg-emerald-500/10", text: "text-emerald-400", border: "border-emerald-500/20", diasDesdeUltima, intervaloMedio, ultimaData, ultimosItens }
  if (razao <= 2)
    return { nivel: "atencao", label: "De olho", cor: "#eab308", bg: "bg-yellow-500/10", text: "text-yellow-400", border: "border-yellow-500/20", diasDesdeUltima, intervaloMedio, ultimaData, ultimosItens }
  if (razao <= 4)
    return { nivel: "esfriando", label: "Esfriando", cor: "#f97316", bg: "bg-orange-500/10", text: "text-orange-400", border: "border-orange-500/20", diasDesdeUltima, intervaloMedio, ultimaData, ultimosItens }
  return { nivel: "sumiu", label: "Sumiu", cor: "#ef4444", bg: "bg-red-500/10", text: "text-red-400", border: "border-red-500/20", diasDesdeUltima, intervaloMedio, ultimaData, ultimosItens }
}

// Monta uma sugestão de mensagem de reconquista já personalizada — o
// lojista pode editar antes de enviar, é só um ponto de partida.
export function mensagemReconquista(cliente, analise) {
  const nome = primeiroNome(cliente.nome)
  const itemRef = analise.ultimosItens?.[0]?.nome

  if (analise.nivel === "sem-compras") {
    return `Oi ${nome}! Tudo bem? Vi que você ainda não deu as caras por aqui — se precisar de algo, tô à disposição! 😊`
  }
  if (analise.nivel === "atencao") {
    return `Oi ${nome}! Tudo bem? Faz uns diazinhos que você não aparece por aqui, já lembrei de você essa semana 😄 Qualquer coisa que precisar, é só chamar!`
  }
  if (analise.nivel === "esfriando") {
    return `Oi ${nome}! Faz um tempinho que a gente não se vê${itemRef ? ` desde aquele(a) ${itemRef}` : ""}. Chegaram novidades que acho que você vai curtir — dá uma passada quando puder!`
  }
  if (analise.nivel === "sumiu") {
    return `Oi ${nome}, tudo bem? Já faz um tempo desde sua última compra e ficamos com saudade! Se precisar de alguma coisa ou quiser ver as novidades, tamos te esperando 🙂`
  }
  return `Oi ${nome}! Tudo bem?`
}

export function LoyaltyRing({ pct, cor, size = 56, children }) {
  const stroke = 3
  const raio = (size - stroke) / 2
  const circ = 2 * Math.PI * raio
  const offset = circ - (Math.max(pct, 4) / 100) * circ

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 absolute inset-0">
        <circle cx={size / 2} cy={size / 2} r={raio} fill="none" stroke="currentColor" className="text-muted" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={raio}
          fill="none"
          stroke={cor}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.4s ease", filter: `drop-shadow(0 0 4px ${cor}80)` }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

function ClientRow({ cliente, maxCompras, analise, onEdit, onDelete, onOpenHistorico }) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const tier = tierDe(cliente.totalCompras)
  const pct = maxCompras > 0 ? (cliente.totalCompras / maxCompras) * 100 : 0
  const mostrarReconquista = cliente.telefone && (analise.nivel === "esfriando" || analise.nivel === "sumiu")

  return (
    <>
      <div
        className="flex items-start gap-3 py-3.5 px-1 rounded-lg hover:bg-muted/40 transition-colors cursor-pointer sm:items-center sm:gap-4 sm:px-2"
        onClick={() => onOpenHistorico(cliente)}
      >
        <LoyaltyRing pct={pct} cor={tier.cor}>
          <Avatar className={`h-11 w-11 ${tier.bg}`}>
            <AvatarFallback className={`bg-transparent font-semibold ${tier.text}`}>
              {iniciais(cliente.nome)}
            </AvatarFallback>
          </Avatar>
        </LoyaltyRing>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold leading-tight truncate max-sm:w-full">{cliente.nome}</p>
            <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${tier.bg} ${tier.text} ${tier.border}`}>
              {tier.label}
            </span>
            {cliente.tipo === "avulso" && (
              <span className="text-[11px] px-2 py-0.5 rounded-full border font-medium bg-orange-500/10 text-orange-400 border-orange-500/20">
                Avulso
              </span>
            )}
            <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${analise.bg} ${analise.text} ${analise.border}`}>
              {analise.label}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
            {cliente.telefone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{cliente.telefone}</span>}
            {cliente.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{cliente.email}</span>}
            {cliente.cidade && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{cliente.cidade}</span>}
            {analise.diasDesdeUltima !== null && (
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                Última compra {analise.diasDesdeUltima === 0 ? "hoje" : `há ${analise.diasDesdeUltima} dia${analise.diasDesdeUltima > 1 ? "s" : ""}`}
              </span>
            )}
          </div>
        </div>

        <div className="text-right shrink-0">
          <p className="hidden text-xs text-muted-foreground sm:block">Total comprado</p>
          <p className="text-sm font-bold sm:text-base">R$ {cliente.totalCompras.toLocaleString("pt-BR")}</p>
        </div>

        {mostrarReconquista && (
          <a
            href={linkWhatsApp(cliente.telefone, mensagemReconquista(cliente, analise))}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="Mandar mensagem de reconquista"
          >
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5 shrink-0 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-400"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reconquistar</span>
            </Button>
          </a>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenuItem onClick={() => onEdit(cliente)}>
              <Pencil className="h-4 w-4 mr-2" />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem className="text-red-500 focus:text-red-500" onClick={() => setConfirmOpen(true)}>
              <Trash2 className="h-4 w-4 mr-2" />
              Excluir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que quer excluir "{cliente.nome}"? Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-red-500 hover:bg-red-600 text-white" onClick={() => onDelete(cliente.id)}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function Clientes({ clientes, setClientes, vendas: vendasMemoria = [] }) {
  const { empresaId } = useEmpresa()
  // Radar de retorno: vendas buscadas do banco (antes dependia da memória e, abrindo
  // Clientes direto, todo mundo aparecia como "nunca comprou").
  const [vendasDb, setVendasDb] = useState(null)
  useEffect(() => { carregarVendasCompletas().then(({ data }) => data && setVendasDb(data)) }, [empresaId])
  const vendas = vendasDb ?? vendasMemoria
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [filtroTipo, setFiltroTipo] = useState("todos")
  const [modoOrdem, setModoOrdem] = useState("nome") // "nome" | "retorno"
  // Mostra 50 por vez: cada linha tem menu e janela de excluir, todos de uma vez travava a tela
  const POR_VEZ = 50
  const [limite, setLimite] = useState(POR_VEZ)
  useEffect(() => { setLimite(POR_VEZ) }, [busca, filtroTipo, modoOrdem])
  const [editando, setEditando] = useState(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    carregarClientes()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  async function carregarClientes() {
    setCarregando(true)
    const { data, error } = await supabase
      .from("clientes")
      .select("*")
      .order("criado_em", { ascending: false })

    if (error) {
      setErro(error.message)
    } else {
      setClientes(data.map(paraFront))
      setErro(null)
    }
    setCarregando(false)
  }

  async function handleAddClient(novoCliente) {
    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return
    }

    const { data, error } = await supabase
      .from("clientes")
      .insert({ ...paraBanco(novoCliente), empresa_id: empresaId })
      .select()
      .single()

    if (error) {
      alert("Erro ao salvar cliente: " + error.message)
      return
    }
    setClientes((prev) => [paraFront(data), ...prev])
  }

  async function handleEditClient(clienteAtualizado) {
    const { data, error } = await supabase
      .from("clientes")
      .update(paraBanco(clienteAtualizado))
      .eq("id", clienteAtualizado.id)
      .select()
      .single()

    if (error) {
      alert("Erro ao editar cliente: " + error.message)
      return
    }
    setClientes((prev) => prev.map((c) => (c.id === data.id ? paraFront(data) : c)))
    setEditando(null)
  }

  async function handleDeleteClient(id) {
    const cliente = clientes.find((c) => c.id === id)
    const { error } = await supabase.from("clientes").delete().eq("id", id)

    if (error) {
      alert("Erro ao excluir cliente: " + error.message)
      return
    }
    setClientes((prev) => prev.filter((c) => c.id !== id))
    registrarAuditoria({
      acao: "excluir",
      entidade: "cliente",
      entidadeId: id,
      entidadeNome: cliente?.nome,
    })
  }

  function abrirEdicao(cliente) {
    setEditando(cliente)
    setDialogOpen(true)
  }

  const clientesFiltrados = clientes.filter((c) => {
    const bateBusca = c.nome.toLowerCase().includes(busca.toLowerCase())
    const bateTipo = filtroTipo === "todos" || c.tipo === filtroTipo
    return bateBusca && bateTipo
  })

  const cidadesUnicas = new Set(clientes.map((c) => c.cidade).filter(Boolean)).size
  const clientesAtivos = clientes.filter((c) => c.totalCompras > 0).length
  const maxCompras = Math.max(...clientes.map((c) => c.totalCompras), 0)
  const clienteDestaque = clientes.find((c) => c.totalCompras === maxCompras && maxCompras > 0)

  // Agrupa as vendas por cliente pra alimentar o radar de retorno — dá pra
  // reaproveitar em qualquer lugar da página sem refazer o cálculo.
  const vendasPorCliente = {}
  for (const v of vendas) {
    if (!v.clienteId) continue
    if (!vendasPorCliente[v.clienteId]) vendasPorCliente[v.clienteId] = []
    vendasPorCliente[v.clienteId].push(v)
  }
  const analisesPorCliente = {}
  for (const c of clientes) {
    analisesPorCliente[c.id] = analisarRetorno(vendasPorCliente[c.id])
  }
  const emRiscoCount = clientes.filter(
    (c) => analisesPorCliente[c.id].nivel === "esfriando" || analisesPorCliente[c.id].nivel === "sumiu"
  ).length

  let grupos
  if (modoOrdem === "retorno") {
    const ordemNivel = { sumiu: 0, esfriando: 1, atencao: 2, "sem-compras": 3, ativo: 4 }
    const ordenadosPorRetorno = clientesFiltrados
      .slice()
      .sort((a, b) => {
        const diff = ordemNivel[analisesPorCliente[a.id].nivel] - ordemNivel[analisesPorCliente[b.id].nivel]
        if (diff !== 0) return diff
        return (analisesPorCliente[b.id].diasDesdeUltima ?? -1) - (analisesPorCliente[a.id].diasDesdeUltima ?? -1)
      })
    grupos = { "Por prioridade de retorno": ordenadosPorRetorno.slice(0, limite) }
  } else {
    grupos = clientesFiltrados
      .slice()
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      .slice(0, limite)
      .reduce((acc, cliente) => {
        const letra = cliente.nome[0]?.toUpperCase() ?? "#"
        if (!acc[letra]) acc[letra] = []
        acc[letra].push(cliente)
        return acc
      }, {})
  }

  if (carregando) {
    return <p className="text-muted-foreground">Carregando clientes...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar clientes: {erro}</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="lg-eyebrow">Relacionamento</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Clientes</h1>
          <p className="text-sm text-muted-foreground">Gerencie sua base de clientes</p>
        </div>
        <ClientFormDialog onAddClient={handleAddClient} />
      </div>

      {clienteDestaque && (
        <div className="relative overflow-hidden rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-500/10 via-violet-500/5 to-transparent p-5">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400 shadow-[0_0_20px_-2px_rgba(139,92,246,0.5)]">
              <Crown className="h-6 w-6" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-violet-400 font-medium uppercase tracking-wide">Cliente destaque</p>
              <p className="font-bold text-lg truncate">{clienteDestaque.nome}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-muted-foreground">Já gastou</p>
              <p className="text-xl font-bold dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent">
                R$ {clienteDestaque.totalCompras.toLocaleString("pt-BR")}
              </p>
            </div>
          </div>
        </div>
      )}

      {emRiscoCount > 0 && (
        <div className="relative overflow-hidden rounded-xl border border-orange-500/30 bg-gradient-to-r from-orange-500/10 via-orange-500/5 to-transparent p-5">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400 shadow-[0_0_20px_-2px_rgba(249,115,22,0.5)]">
              <Radar className="h-6 w-6" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-orange-400 font-medium uppercase tracking-wide">Radar de retorno</p>
              <p className="font-bold text-lg">
                {emRiscoCount} cliente{emRiscoCount > 1 ? "s" : ""} esfriando ou sumido{emRiscoCount > 1 ? "s" : ""}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Comparado com o ritmo de compra de cada um — não é um prazo fixo pra todo mundo.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-2 border-orange-500/30 text-orange-400 hover:bg-orange-500/10 hover:text-orange-400 shrink-0"
              onClick={() => setModoOrdem("retorno")}
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              Ver quem precisa de atenção
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-6 flex-wrap text-sm">
        <span className="flex items-center gap-2">
          <Users className="h-4 w-4 text-blue-500" />
          <b>{clientes.length}</b> <span className="text-muted-foreground">clientes</span>
        </span>
        <span className="flex items-center gap-2">
          <Crown className="h-4 w-4 text-emerald-500" />
          <b>{clientesAtivos}</b> <span className="text-muted-foreground">já compraram</span>
        </span>
        <span className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-violet-500" />
          <b>{cidadesUnicas}</b> <span className="text-muted-foreground">cidades atendidas</span>
        </span>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar cliente..."
            className="pl-8"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>

        <div className="flex gap-2">
          {[
            { valor: "todos", label: "Todos" },
            { valor: "cadastrado", label: "Cadastrados" },
            { valor: "avulso", label: "Avulsos" },
          ].map((f) => (
            <Button
              key={f.valor}
              size="sm"
              variant={filtroTipo === f.valor ? "default" : "outline"}
              onClick={() => setFiltroTipo(f.valor)}
            >
              {f.label}
            </Button>
          ))}
        </div>

        <div className="flex gap-2 sm:ml-auto">
          <Button
            size="sm"
            variant={modoOrdem === "nome" ? "default" : "outline"}
            className="gap-1.5"
            onClick={() => setModoOrdem("nome")}
          >
            <Users className="h-3.5 w-3.5" />
            A-Z
          </Button>
          <Button
            size="sm"
            variant={modoOrdem === "retorno" ? "default" : "outline"}
            className="gap-1.5"
            onClick={() => setModoOrdem("retorno")}
          >
            <Radar className="h-3.5 w-3.5" />
            Chance de voltar
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border overflow-hidden">
        {Object.keys(grupos).length === 0 ? (
          <p className="text-center text-muted-foreground py-10">Nenhum cliente encontrado.</p>
        ) : (
          Object.keys(grupos).sort().map((letra) => (
            <div key={letra}>
              <div className="sticky top-0 z-10 bg-background/95 backdrop-blur px-4 py-1.5 text-xs font-bold text-violet-400 border-b border-t border-border first:border-t-0">
                {letra}
              </div>
              <div className="divide-y divide-border/60 px-2">
                {grupos[letra].map((cliente) => (
                  <ClientRow
                    key={cliente.id}
                    cliente={cliente}
                    maxCompras={maxCompras}
                    analise={analisesPorCliente[cliente.id]}
                    onEdit={abrirEdicao}
                    onDelete={handleDeleteClient}
                    onOpenHistorico={(c) => navigate(`/clientes/${c.id}`)}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
      {clientesFiltrados.length > limite && (
        <div className="flex flex-col items-center gap-1">
          <Button variant="outline" onClick={() => setLimite((l) => l + POR_VEZ * 2)}>
            Mostrar mais {Math.min(POR_VEZ * 2, clientesFiltrados.length - limite)} clientes
          </Button>
          <span className="text-xs text-muted-foreground">
            Mostrando {limite} de {clientesFiltrados.length}. Pra achar alguém, use a busca.
          </span>
        </div>
      )}

      <ClientFormDialog
        onEditClient={handleEditClient}
        clienteEditando={editando}
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v)
          if (!v) setEditando(null)
        }}
        trigger={<span className="hidden" />}
      />
    </div>
  )
}
