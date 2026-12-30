// src/components/notification-center.jsx
import { useEffect, useState, useCallback } from "react"
import { useNavigate } from "react-router-dom"
import { Bell, AlertTriangle, Clock, PackageX, PartyPopper } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"

const DIAS_VENCIMENTO_PROXIMO = 3
const ESTOQUE_BAIXO = 5

function hojeISO() {
  return new Date().toISOString().slice(0, 10)
}

function diasEntre(dataISO, hojeStr) {
  const a = new Date(dataISO + "T00:00:00")
  const b = new Date(hojeStr + "T00:00:00")
  return Math.round((a - b) / 86400000)
}

const CORES = {
  vermelho: {
    dot: "bg-red-500",
    icon: "text-red-500",
    bg: "bg-red-500/10",
  },
  amarelo: {
    dot: "bg-amber-500",
    icon: "text-amber-500",
    bg: "bg-amber-500/10",
  },
  laranja: {
    dot: "bg-orange-500",
    icon: "text-orange-500",
    bg: "bg-orange-500/10",
  },
  verde: {
    dot: "bg-emerald-500",
    icon: "text-emerald-500",
    bg: "bg-emerald-500/10",
  },
}

function ItemNotificacao({ notificacao, onClick }) {
  const cor = CORES[notificacao.cor]
  const Icone = notificacao.icone
  return (
    <button
      onClick={onClick}
      className="flex w-full items-start gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-accent transition-colors"
    >
      <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${cor.bg}`}>
        <Icone className={`h-3.5 w-3.5 ${cor.icon}`} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block font-medium leading-tight">{notificacao.titulo}</span>
        <span className="block text-xs text-muted-foreground leading-tight mt-0.5">
          {notificacao.descricao}
        </span>
      </span>
    </button>
  )
}

export function NotificationCenter() {
  const { empresaId } = useEmpresa()
  const [notificacoes, setNotificacoes] = useState([])
  const [carregando, setCarregando] = useState(true)
  const navigate = useNavigate()

  const carregar = useCallback(async () => {
    if (!empresaId) {
      setNotificacoes([])
      setCarregando(false)
      return
    }
    setCarregando(true)
    const hoje = hojeISO()

    const [produtosRes, notasRes, configRes, vendasRes] = await Promise.all([
      supabase.from("produtos").select("id, nome, estoque, estoque_minimo"),
      supabase
        .from("notas_promissorias")
        .select("id, nome_devedor, valor, data_vencimento, status")
        .eq("status", "Pendente")
        .order("data_vencimento", { ascending: true }),
      supabase.from("configuracoes").select("meta_mensal").eq("empresa_id", empresaId).maybeSingle(),
      supabase.from("vendas").select("total, criado_em"),
    ])

    const lista = []

    // Notas vencidas / vencendo em breve
    if (!notasRes.error && notasRes.data) {
      for (const nota of notasRes.data) {
        const dias = diasEntre(nota.data_vencimento, hoje)
        if (dias < 0) {
          lista.push({
            id: `nota-vencida-${nota.id}`,
            cor: "vermelho",
            icone: AlertTriangle,
            titulo: `Nota promissória vencida`,
            descricao: `${nota.nome_devedor} — R$ ${Number(nota.valor).toFixed(2)} (venceu há ${Math.abs(dias)} dia${Math.abs(dias) === 1 ? "" : "s"})`,
            destino: "/vendas",
            prioridade: 0,
          })
        } else if (dias <= DIAS_VENCIMENTO_PROXIMO) {
          lista.push({
            id: `nota-proxima-${nota.id}`,
            cor: "amarelo",
            icone: Clock,
            titulo: `Nota promissória vence em breve`,
            descricao: `${nota.nome_devedor} — R$ ${Number(nota.valor).toFixed(2)} (${dias === 0 ? "vence hoje" : `em ${dias} dia${dias === 1 ? "" : "s"}`})`,
            destino: "/vendas",
            prioridade: 1,
          })
        }
      }
    }

    // Estoque baixo / esgotado
    if (!produtosRes.error && produtosRes.data) {
      for (const produto of produtosRes.data) {
        // cada produto pode ter o seu estoque mínimo; sem ele, vale o padrão
        if (produto.estoque > (produto.estoque_minimo ?? ESTOQUE_BAIXO)) continue
        const esgotado = produto.estoque === 0
        lista.push({
          id: `produto-${produto.id}`,
          cor: esgotado ? "vermelho" : "laranja",
          icone: PackageX,
          titulo: esgotado ? "Produto esgotado" : "Estoque baixo",
          descricao: `${produto.nome} — ${produto.estoque} un. em estoque`,
          destino: "/produtos",
          prioridade: esgotado ? 0 : 2,
        })
      }
    }

    // Meta do mês batida
    const metaMensal = Number(configRes.data?.meta_mensal ?? 0)
    if (metaMensal > 0 && !vendasRes.error && vendasRes.data) {
      const agora = new Date()
      const totalMes = vendasRes.data
        .filter((v) => {
          const d = new Date(v.criado_em)
          return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear()
        })
        .reduce((acc, v) => acc + Number(v.total || 0), 0)

      if (totalMes >= metaMensal) {
        lista.push({
          id: "meta-batida",
          cor: "verde",
          icone: PartyPopper,
          titulo: "Meta do mês batida! 🎉",
          descricao: `R$ ${totalMes.toFixed(2)} de R$ ${metaMensal.toFixed(2)}`,
          destino: "/",
          prioridade: 3,
        })
      }
    }

    lista.sort((a, b) => a.prioridade - b.prioridade)
    setNotificacoes(lista)
    setCarregando(false)
  }, [empresaId])

  useEffect(() => {
    carregar()
    const intervalo = setInterval(carregar, 5 * 60 * 1000) // atualiza a cada 5 min
    return () => clearInterval(intervalo)
  }, [carregar])

  const totalAlertas = notificacoes.filter((n) => n.cor !== "verde").length

  return (
    <DropdownMenu onOpenChange={(aberto) => aberto && carregar()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-4 w-4" />
          {totalAlertas > 0 && (
            <Badge className="absolute -top-1 -right-1 h-4 min-w-4 justify-center rounded-full px-1 text-[10px] bg-red-500 hover:bg-red-500 border-0">
              {totalAlertas > 9 ? "9+" : totalAlertas}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-2 py-1.5">
          <span className="text-sm font-semibold">Notificações</span>
          {notificacoes.length > 0 && (
            <span className="text-xs text-muted-foreground">{notificacoes.length}</span>
          )}
        </div>
        <DropdownMenuSeparator />
        <div className="max-h-80 overflow-y-auto">
          {carregando ? (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">Carregando...</p>
          ) : notificacoes.length === 0 ? (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">
              Nenhuma notificação por aqui 👍
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {notificacoes.map((n) => (
                <ItemNotificacao key={n.id} notificacao={n} onClick={() => navigate(n.destino)} />
              ))}
            </div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
