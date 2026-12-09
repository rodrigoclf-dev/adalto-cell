import { useState, useEffect } from "react"
import { Home, Package, Users, ShoppingCart, Truck, BarChart3, Settings, CalendarDays, Wrench, ShieldCheck, FileSignature, CreditCard, Hammer } from "lucide-react"
import { Link, useLocation } from "react-router-dom"
import { ConfiguracoesDialog } from "@/components/configuracoes-dialog"
import { supabase } from "@/lib/supabase"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

const items = [
  { title: "Dashboard", url: "/", icon: Home },
  { title: "Produtos", url: "/produtos", icon: Package },
  { title: "Clientes", url: "/clientes", icon: Users },
  { title: "Vendas", url: "/vendas", icon: ShoppingCart },
  { title: "Maquininha", url: "/maquininha", icon: CreditCard },
  { title: "Notas promissórias", url: "/notas-promissorias", icon: FileSignature },
  { title: "Agenda", url: "/agenda", icon: CalendarDays },
  { title: "Compras", url: "/compras", icon: Truck },
  { title: "Relatórios", url: "/relatorios", icon: BarChart3 },
  { title: "Assistência", url: "/assistencia", icon: Wrench },
  { title: "Mão de Obra", url: "/mao-de-obra", icon: Hammer },
  { title: "Auditoria", url: "/auditoria", icon: ShieldCheck },
]

function CountBadge({ quantidade }) {
  if (!quantidade || quantidade === 0) return null
  return (
    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[linear-gradient(135deg,var(--signal),var(--signal-2))] px-1.5 text-[11px] font-bold text-white shadow-[0_0_10px_-2px_hsl(191_90%_50%/0.7)]">
      {quantidade > 99 ? "99+" : quantidade}
    </span>
  )
}

function SignalMark() {
  return (
    <span className="signal-bars text-white/90">
      <span></span><span></span><span></span><span></span>
    </span>
  )
}

export function AppSidebar() {
  const location = useLocation()
  const [estoqueBaixoCount, setEstoqueBaixoCount] = useState(0)
  const [osProntasCount, setOsProntasCount] = useState(0)
  const [logoUrl, setLogoUrl] = useState(null)
  const [nomeLoja, setNomeLoja] = useState("Adalto Cell")

  useEffect(() => {
    carregarAvisos()
  }, [location.pathname])

  async function carregarAvisos() {
    const { data: config } = await supabase
      .from("configuracoes")
      .select("mostrar_alerta_estoque, estoque_minimo, logo_url, nome_loja")
      .eq("id", 1)
      .single()

    setLogoUrl(config?.logo_url || null)
    setNomeLoja(config?.nome_loja || "Adalto Cell")

    if (config?.mostrar_alerta_estoque) {
      const { data: produtos } = await supabase.from("produtos").select("estoque")
      const minimo = config.estoque_minimo ?? 5
      const baixos = (produtos ?? []).filter((p) => p.estoque <= minimo).length
      setEstoqueBaixoCount(baixos)
    } else {
      setEstoqueBaixoCount(0)
    }

    const { data: ordens } = await supabase
      .from("ordens_servico")
      .select("id")
      .eq("status", "Pronto p/ retirada")
    setOsProntasCount((ordens ?? []).length)
  }

  const badgesPorRota = {
    "/produtos": estoqueBaixoCount,
    "/assistencia": osProntasCount,
  }

  return (
    <Sidebar variant="floating" collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2.5 px-2 py-3">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[linear-gradient(135deg,var(--signal-2),var(--signal))] shadow-[0_0_18px_-3px_hsl(221_85%_55%/0.65)]">
            {logoUrl ? (
              <img src={logoUrl} alt={nomeLoja} className="h-full w-full object-cover" />
            ) : (
              <SignalMark />
            )}
          </div>
          <span className="truncate font-display text-lg font-semibold tracking-tight text-sidebar-foreground group-data-[collapsible=icon]:hidden">
            {nomeLoja}
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === item.url}
                    className="text-[0.92rem] py-5 [&>svg]:size-5 data-[active=true]:bg-[linear-gradient(90deg,hsl(221_55%_16%),hsl(221_45%_13%))] data-[active=true]:shadow-[inset_2px_0_0_0_var(--signal-2)] data-[active=true]:text-sidebar-accent-foreground"
                  >
                    <Link to={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                      <CountBadge quantidade={badgesPorRota[item.url]} />
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <ConfiguracoesDialog
              trigger={
                <SidebarMenuButton className="text-[0.92rem] py-5 [&>svg]:size-5">
                  <Settings />
                  <span>Configurações</span>
                </SidebarMenuButton>
              }
            />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
