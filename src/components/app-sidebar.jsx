import { useState, useEffect } from "react"
import { Settings, ShieldAlert, ArrowLeft, RefreshCcw } from "lucide-react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { ConfiguracoesDialog } from "@/components/configuracoes-dialog"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { MODULOS, temPermissao } from "@/lib/permissoes"
import { NAV_GROUPS } from "@/lib/navegacao"
import { Gorro } from "@/components/fundo-loja"
import { useNatal } from "@/lib/natal"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

/* Acento por família de módulo — igual ao critério aprovado no
   /design-preview: a cor não é decoração, ela identifica o que o
   módulo "é" (dinheiro, estoque, pessoas ou sinal/geral). Aparece
   só no ícone do item ativo, nunca como bloco de cor. */
//
// Itens agrupados por família funcional (Geral / Vendas / Estoque /
// Clientes / Gestão). O agrupamento é só de hierarquia visual — a
// lista final continua filtrada por permissão como antes, e a rota
// e o comportamento de cada item não mudam.
// Lista movida para src/lib/navegacao.js — também usada pela busca
// global do topbar, pra não ter duas fontes de verdade sobre as rotas.
const groups = NAV_GROUPS

function CountBadge({ quantidade }) {
  if (!quantidade || quantidade === 0) return null
  return (
    <span className="ml-auto flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[linear-gradient(135deg,var(--signal),var(--signal-2))] px-1 text-[10px] font-bold leading-none text-white shadow-[0_0_8px_-2px_color-mix(in_srgb,var(--signal)_70%,transparent)]">
      {quantidade > 99 ? "99+" : quantidade}
    </span>
  )
}

function SignalMark() {
  return <span className="brand-orb" />
}

// Classe compartilhada por TODO item clicável da sidebar (menu, rodapé,
// atalho do super admin) — garante o mesmo peso, altura e microinteração
// em qualquer lugar, sem repetir a receita inteira em cada botão.
// Radius grande e uniforme (linguagem "Aurora"), leve deslize ao
// passar o mouse e leve elevação ao pressionar.
const itemClass =
  "h-9 gap-2.5 rounded-xl pl-3 pr-2 text-[0.85rem] tracking-[-0.005em] " +
  "transition-[background-color,color,box-shadow,transform] duration-200 [transition-timing-function:var(--ease-spring)] " +
  "[&>svg]:size-[17px] [&>svg]:shrink-0 [&>svg]:transition-[color,transform] [&>svg]:duration-200 " +
  "hover:bg-sidebar-accent/60 hover:translate-x-0.5 active:scale-[0.985] " +
  "data-[active=true]:font-semibold data-[active=true]:shadow-[0_1px_3px_-1px_rgba(0,0,0,0.1)]"

export function AppSidebar() {
  const location = useLocation()
  const navigate = useNavigate()
  const { empresaId, empresa, eSuperAdmin, emAcessoSuperAdmin, recarregarEmpresa } = useEmpresa()
  const { operador, carregandoEquipe } = useOperador()
  // Mesmos itens, mas reorganizados por grupo — só para renderização.
  // Grupos que ficam vazios após o filtro de permissão somem inteiros
  // (sem rótulo solto sem nada embaixo).
  const gruposVisiveis = carregandoEquipe
    ? []
    : groups
        .map((g) => ({
          ...g,
          items: g.items.filter((item) => temPermissao(operador?.papel, item.modulo, "ver")),
        }))
        .filter((g) => g.items.length > 0)
  const podeVerConfiguracoes = !carregandoEquipe && temPermissao(operador?.papel, MODULOS.CONFIGURACOES, "ver")
  const [estoqueBaixoCount, setEstoqueBaixoCount] = useState(0)
  const [osProntasCount, setOsProntasCount] = useState(0)
  const natal = useNatal()
  const [logoUrl, setLogoUrl] = useState(null)
  const [nomeLoja, setNomeLoja] = useState("Adalto Cell")
  const [encerrandoAcesso, setEncerrandoAcesso] = useState(false)

  useEffect(() => {
    if (empresaId) carregarAvisos()
  }, [location.pathname, empresaId])

  async function handleSairDaEmpresa() {
    if (encerrandoAcesso) return
    setEncerrandoAcesso(true)
    try {
      await supabase.rpc("superadmin_encerrar_acesso_empresa")
      await recarregarEmpresa()
      navigate("/plataforma-admin")
    } catch (err) {
      console.error("Erro ao sair da empresa:", err.message)
    } finally {
      setEncerrandoAcesso(false)
    }
  }

  async function carregarAvisos() {
    if (!empresaId) return
    const { data: config } = await supabase
      .from("configuracoes")
      .select("mostrar_alerta_estoque, estoque_minimo, logo_url, nome_loja")
      .eq("empresa_id", empresaId)
      .maybeSingle()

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
    <Sidebar variant="floating" collapsible="icon" className="app-sidebar">
      <SidebarHeader>
        <div className="flex items-center gap-2.5 border-b border-sidebar-border/60 px-2 pb-3 pt-1">
          <span className="relative shrink-0">
          {natal && <Gorro className="loja-gorro absolute -left-2 -top-3 z-10 w-7" />}
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[linear-gradient(135deg,var(--signal-2),var(--signal))] shadow-[0_6px_16px_-6px_color-mix(in_srgb,var(--signal)_60%,transparent)]">
            {logoUrl ? (
              <img src={logoUrl} alt={nomeLoja} className="h-full w-full object-cover" />
            ) : (
              <SignalMark />
            )}
          </div>
          </span>
          <span className="min-w-0 leading-tight group-data-[collapsible=icon]:hidden">
            <span className="block truncate font-display text-[1.02rem] font-medium tracking-tight text-sidebar-foreground">
              {nomeLoja}
            </span>
            <span className="block truncate text-[0.7rem] text-muted-foreground">Oficina Tech</span>
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent className="gap-0.5">
        {eSuperAdmin && emAcessoSuperAdmin && (
          <SidebarGroup className="pb-1">
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={handleSairDaEmpresa}
                    disabled={encerrandoAcesso}
                    className={itemClass + " font-semibold text-primary hover:bg-primary/10 hover:text-primary"}
                  >
                    {encerrandoAcesso ? <RefreshCcw className="animate-spin" /> : <ArrowLeft />}
                    <span>Painel RC</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {gruposVisiveis.map((grupo, idx) => (
          <SidebarGroup key={grupo.label ?? `grupo-${idx}`} className={grupo.label ? "mt-2.5 first:mt-1" : "mt-0.5"}>
            {grupo.label && (
              <SidebarGroupLabel className="px-3 text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-sidebar-foreground/40">
                {grupo.label}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {grupo.items.map((item) => {
                  const ativo = location.pathname === item.url
                  return (
                    <SidebarMenuItem key={item.title} className="relative">
                      {/* Indicador de seleção: um ponto luminoso que nasce do
                          centro do item (scale) com um leve halo, em vez da
                          barrinha reta anterior — sensação mais orgânica de
                          "acender", não de retângulo azul comum. */}
                      <span
                        aria-hidden
                        className={
                          "pointer-events-none absolute left-1.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full transition-all duration-300 [transition-timing-function:var(--ease-spring)] group-data-[collapsible=icon]:hidden " +
                          (ativo ? "scale-100 opacity-100" : "scale-0 opacity-0")
                        }
                        style={{ backgroundColor: item.accent, boxShadow: `0 0 8px 1px color-mix(in srgb, ${item.accent} 65%, transparent)` }}
                      />
                      <SidebarMenuButton
                        asChild
                        isActive={ativo}
                        className={itemClass}
                        style={
                          ativo
                            ? { backgroundColor: `color-mix(in srgb, ${item.accent} 9%, var(--sidebar-accent))` }
                            : undefined
                        }
                      >
                        <Link to={item.url}>
                          <item.icon
                            strokeWidth={ativo ? 2 : 1.75}
                            style={{ color: ativo ? item.accent : undefined }}
                          />
                          <span>{item.title}</span>
                          <CountBadge quantidade={badgesPorRota[item.url]} />
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border/60 pt-2">
        <SidebarMenu className="gap-0.5">
          {eSuperAdmin && !empresa && (
            <SidebarMenuItem>
              <SidebarMenuButton asChild className={itemClass + " text-amber-500/90 hover:bg-amber-500/10 hover:text-amber-500"}>
                <Link to="/plataforma-admin">
                  <ShieldAlert strokeWidth={1.75} />
                  <span>Painel da Plataforma</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {podeVerConfiguracoes ? (
            <SidebarMenuItem>
              <ConfiguracoesDialog
                trigger={
                  <SidebarMenuButton className={itemClass}>
                    <Settings strokeWidth={1.75} />
                    <span>Configurações</span>
                  </SidebarMenuButton>
                }
              />
            </SidebarMenuItem>
          ) : null}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
