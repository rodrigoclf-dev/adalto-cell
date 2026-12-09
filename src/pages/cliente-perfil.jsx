import { useState, useEffect } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  ShoppingBag,
  Wrench,
  Wallet,
  Calendar,
  ShieldCheck,
  Clock,
  Sparkles,
  MessageCircle,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { linkWhatsApp } from "@/lib/whatsapp"
import { useEmpresa } from "@/contexts/empresa-context"
import { tierDe, iniciais, formatarData, LoyaltyRing, analisarRetorno, mensagemReconquista } from "@/pages/clientes"

function formatarDataCurta(iso) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })
}

function tempoComoCliente(criadoEm) {
  if (!criadoEm) return "—"
  const inicio = new Date(criadoEm)
  const hoje = new Date()
  let meses = (hoje.getFullYear() - inicio.getFullYear()) * 12 + (hoje.getMonth() - inicio.getMonth())
  if (hoje.getDate() < inicio.getDate()) meses -= 1
  if (meses < 1) return "menos de 1 mês"
  if (meses < 12) return `${meses} ${meses === 1 ? "mês" : "meses"}`
  const anos = Math.floor(meses / 12)
  const mesesRestantes = meses % 12
  if (mesesRestantes === 0) return `${anos} ${anos === 1 ? "ano" : "anos"}`
  return `${anos} ${anos === 1 ? "ano" : "anos"} e ${mesesRestantes} ${mesesRestantes === 1 ? "mês" : "meses"}`
}

function diasEntre(inicioISO, fimData) {
  const inicio = new Date(inicioISO)
  return Math.floor((fimData - inicio) / (1000 * 60 * 60 * 24))
}

const STATUS_OS_CLASSES = {
  "Aguardando avaliação": "bg-slate-500/10 text-slate-400 border-slate-500/20",
  "Aguardando peça": "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "Em conserto": "bg-blue-500/10 text-blue-400 border-blue-500/20",
  "Pronto p/ retirada": "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  "Entregue": "bg-violet-500/10 text-violet-400 border-violet-500/20",
  "Cancelado": "bg-red-500/10 text-red-400 border-red-500/20",
}

function StatCard({ icon: Icon, label, valor, sub, cor }) {
  return (
    <Card className="card-glow border-border shadow-md">
      <CardContent className="pt-5">
        <div className="flex items-start justify-between">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-xl font-bold mt-1 truncate">{valor}</p>
            {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
          </div>
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${cor}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function ClientePerfil() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { empresaId } = useEmpresa()

  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [cliente, setCliente] = useState(null)
  const [vendas, setVendas] = useState([])
  const [ordens, setOrdens] = useState([])
  const [garantiaPadraoDias, setGarantiaPadraoDias] = useState(90)

  useEffect(() => {
    carregarPerfil()
  }, [empresaId, id])

  async function carregarPerfil() {
    setCarregando(true)

    if (!empresaId) {
      setCarregando(false)
      return
    }

    const [clienteRes, vendasRes, ordensRes, configRes] = await Promise.all([
      supabase.from("clientes").select("*").eq("id", id).single(),
      supabase
        .from("vendas")
        .select("*, venda_itens(*)")
        .eq("cliente_id", id)
        .order("criado_em", { ascending: false }),
      supabase
        .from("ordens_servico")
        .select("*")
        .eq("cliente_id", id)
        .order("criado_em", { ascending: false }),
      supabase.from("configuracoes").select("garantia_padrao_dias").eq("empresa_id", empresaId).maybeSingle(),
    ])

    if (clienteRes.error) {
      setErro(clienteRes.error.message)
      setCarregando(false)
      return
    }

    setCliente(clienteRes.data)
    setVendas(
      (vendasRes.data ?? []).map((row) => ({
        id: row.id,
        total: Number(row.total),
        data: row.criado_em,
        itens: (row.venda_itens ?? []).map((item) => ({
          nome: item.nome_produto ?? item.nome,
          quantidade: item.quantidade,
          preco: Number(item.preco_unitario),
        })),
      }))
    )
    setOrdens(
      (ordensRes.data ?? []).map((row) => ({
        id: row.id,
        aparelho: row.aparelho,
        defeito: row.defeito,
        status: row.status,
        valorFinal: Number(row.valor_final),
        data: row.criado_em,
        entregueEm: row.entregue_em,
      }))
    )
    setGarantiaPadraoDias(configRes.data?.garantia_padrao_dias ?? 90)
    setErro(null)
    setCarregando(false)
  }

  if (carregando) {
    return <p className="text-muted-foreground">Carregando perfil...</p>
  }

  if (erro || !cliente) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" className="gap-2" onClick={() => navigate("/clientes")}>
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Button>
        <p className="text-red-500">Erro ao carregar cliente: {erro ?? "não encontrado"}</p>
      </div>
    )
  }

  const totalGasto = vendas.reduce((acc, v) => acc + v.total, 0)
  const qtdCompras = vendas.length
  const qtdOS = ordens.length
  const ticketMedio = qtdCompras > 0 ? totalGasto / qtdCompras : 0
  const ultimaCompra = vendas[0]?.data ?? null
  const ultimoConserto = ordens[0]?.data ?? null

  const hoje = new Date()
  const garantiasAtivas = ordens.filter(
    (o) => o.status === "Entregue" && o.entregueEm && diasEntre(o.entregueEm, hoje) <= garantiaPadraoDias
  ).length

  const tier = tierDe(totalGasto)
  const analiseRetorno = analisarRetorno(vendas)

  const eventos = [
    ...vendas.map((v) => ({
      tipo: "venda",
      data: v.data,
      id: `v${v.id}`,
      total: v.total,
      itens: v.itens,
    })),
    ...ordens.map((o) => ({
      tipo: "os",
      data: o.data,
      id: `o${o.id}`,
      aparelho: o.aparelho,
      status: o.status,
      valorFinal: o.valorFinal,
    })),
  ].sort((a, b) => new Date(b.data) - new Date(a.data))

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" className="gap-2 -ml-2" onClick={() => navigate("/clientes")}>
        <ArrowLeft className="h-4 w-4" />
        Voltar pra clientes
      </Button>

      <div className="flex items-start gap-4 flex-wrap">
        <LoyaltyRing pct={100} cor={tier.cor} size={72}>
          <Avatar className={`h-16 w-16 ${tier.bg}`}>
            <AvatarFallback className={`bg-transparent text-lg font-semibold ${tier.text}`}>
              {iniciais(cliente.nome)}
            </AvatarFallback>
          </Avatar>
        </LoyaltyRing>

        <div className="flex-1 min-w-[200px]">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold">{cliente.nome}</h1>
            <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${tier.bg} ${tier.text} ${tier.border}`}>
              {tier.label}
            </span>
            <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${analiseRetorno.bg} ${analiseRetorno.text} ${analiseRetorno.border}`}>
              {analiseRetorno.label}
            </span>
          </div>
          <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground flex-wrap">
            {cliente.telefone && (
              <span className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {cliente.telefone}
              </span>
            )}
            {cliente.email && (
              <span className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" />
                {cliente.email}
              </span>
            )}
            {cliente.cidade && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                {cliente.cidade}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1.5">
            Cliente há {tempoComoCliente(cliente.criado_em)}
          </p>
        </div>

        {cliente.telefone && (
          <a
            href={linkWhatsApp(cliente.telefone, mensagemReconquista(cliente, analiseRetorno))}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button type="button" className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </Button>
          </a>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="Total gasto"
          valor={`R$ ${totalGasto.toLocaleString("pt-BR")}`}
          cor="bg-emerald-500/10 text-emerald-500"
        />
        <StatCard
          icon={ShoppingBag}
          label="Compras"
          valor={qtdCompras}
          cor="bg-blue-500/10 text-blue-500"
        />
        <StatCard
          icon={Wrench}
          label="Ordens de serviço"
          valor={qtdOS}
          cor="bg-amber-500/10 text-amber-500"
        />
        <StatCard
          icon={Sparkles}
          label="Ticket médio"
          valor={`R$ ${ticketMedio.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`}
          cor="bg-violet-500/10 text-violet-500"
        />
        <StatCard
          icon={Calendar}
          label="Última compra"
          valor={ultimaCompra ? formatarDataCurta(ultimaCompra) : "—"}
          cor="bg-cyan-500/10 text-cyan-500"
        />
        <StatCard
          icon={Wrench}
          label="Último conserto"
          valor={ultimoConserto ? formatarDataCurta(ultimoConserto) : "—"}
          cor="bg-blue-500/10 text-blue-500"
        />
        <StatCard
          icon={ShieldCheck}
          label="Garantias ativas"
          valor={garantiasAtivas}
          sub={garantiasAtivas > 0 ? `${garantiaPadraoDias} dias de garantia` : undefined}
          cor="bg-emerald-500/10 text-emerald-500"
        />
        <StatCard
          icon={Clock}
          label="Nível de fidelidade"
          valor={tier.label}
          cor="bg-fuchsia-500/10 text-fuchsia-500"
        />
      </div>

      <Card className="card-glow border-border shadow-md">
        <CardContent className="pt-5">
          <h2 className="font-semibold mb-4">Linha do tempo</h2>

          {eventos.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Esse cliente ainda não tem compras nem consertos registrados.
            </p>
          ) : (
            <div className="space-y-4">
              {eventos.map((ev) => (
                <div key={ev.id} className="flex gap-3">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      ev.tipo === "venda" ? "bg-emerald-500/10 text-emerald-500" : "bg-blue-500/10 text-blue-500"
                    }`}
                  >
                    {ev.tipo === "venda" ? <ShoppingBag className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}
                  </div>

                  <div className="flex-1 min-w-0 pb-4 border-b border-border/60 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-sm font-medium">
                        {ev.tipo === "venda" ? "Compra" : ev.aparelho}
                      </p>
                      <span className="text-xs text-muted-foreground">{formatarData(ev.data)}</span>
                    </div>

                    {ev.tipo === "venda" ? (
                      <>
                        <p className="text-sm font-semibold text-emerald-500 mt-0.5">
                          R$ {ev.total.toLocaleString("pt-BR")}
                        </p>
                        {ev.itens?.length > 0 && (
                          <p className="text-xs text-muted-foreground mt-0.5 truncate">
                            {ev.itens.map((i) => `${i.quantidade}x ${i.nome}`).join(", ")}
                          </p>
                        )}
                      </>
                    ) : (
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            STATUS_OS_CLASSES[ev.status] ?? STATUS_OS_CLASSES["Aguardando avaliação"]
                          }`}
                        >
                          {ev.status}
                        </span>
                        {ev.valorFinal > 0 && (
                          <span className="text-xs text-muted-foreground">
                            R$ {ev.valorFinal.toLocaleString("pt-BR")}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
