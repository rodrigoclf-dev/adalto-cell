import { useState, useEffect } from "react"
import { Settings, ShieldAlert, ArrowLeft, RefreshCcw, ChevronDown } from "lucide-react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { ConfiguracoesDialog } from "@/components/configuracoes-dialog"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { MODULOS, temPermissao } from "@/lib/permissoes"
import { NAV_GROUPS } from "@/lib/navegacao"
import { Gorro, ChapeuFesta } from "@/components/fundo-loja"
import { useFesta } from "@/lib/festas"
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
          items: g.items.filter((item) => temPermissao(operador?.papel, item.modulo, "ver") && (!item.papeis || item.papeis.includes(operador?.papel))),
        }))
        .filter((g) => g.items.length > 0)
  const podeVerConfiguracoes = !carregandoEquipe && temPermissao(operador?.papel, MODULOS.CONFIGURACOES, "ver")
  const [estoqueBaixoCount, setEstoqueBaixoCount] = useState(0)
  const [osProntasCount, setOsProntasCount] = useState(0)
  const festa = useFesta()
  // Grupos do menu que abrem e fecham (fica salvo neste computador).
  const [gruposAbertos, setGruposAbertos] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("menu-grupos-abertos") || "{}")
    } catch {
      return {}
    }
  })
  function alternarGrupo(chave, abrir) {
    setGruposAbertos((prev) => {
      const novo = { ...prev, [chave]: abrir }
      try {
        localStorage.setItem("menu-grupos-abertos", JSON.stringify(novo))
      } catch {
        // sem armazenamento: vale só até recarregar
      }
      return novo
    })
  }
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
      const { data: produtos } = await supabase.from("produtos").select("estoque, estoque_minimo")
      const minimo = config.estoque_minimo ?? 5
      // estoque mínimo do próprio produto tem prioridade sobre o padrão da loja
      const baixos = (produtos ?? []).filter((p) => p.estoque <= (p.estoque_minimo ?? minimo)).length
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
    <Sidebar variant="sidebar" collapsible="icon" className="app-sidebar">
      <SidebarHeader>
        <div className="flex flex-col gap-2 border-b border-sidebar-border/60 px-2 pb-3 pt-1 group-data-[collapsible=icon]:items-center">
          <span className="relative shrink-0">
            {festa === "natal" && <Gorro className="loja-gorro absolute -left-2 -top-3 z-10 w-7" />}
            {festa === "anonovo" && <ChapeuFesta className="loja-gorro absolute -left-1.5 -top-4 z-10 w-6" />}
            {/* Menu branco no tema claro (logo clara) e cinza-escuro no escuro (logo escura).
                Menu aberto: logo inteira. Menu fechado: só o ícone. */}
            <img src="/marca/oficina-tech-claro.svg" alt="Oficina Tech" className="h-8 w-auto group-data-[collapsible=icon]:hidden dark:hidden" />
            <img src="/marca/oficina-tech-escuro.svg" alt="Oficina Tech" className="hidden h-8 w-auto dark:block group-data-[collapsible=icon]:!hidden" />
            <img src="/marca/oficina-tech-icone.svg" alt="Oficina Tech" className="hidden h-9 w-9 rounded-xl group-data-[collapsible=icon]:block" />
          </span>
          <span className="flex min-w-0 items-center gap-2 pl-0.5 group-data-[collapsible=icon]:hidden">
            {logoUrl && <img src={logoUrl} alt="" className="h-5 w-5 shrink-0 rounded-md object-cover" />}
            <span className="truncate text-[0.78rem] font-medium text-muted-foreground">{nomeLoja}</span>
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

        {gruposVisiveis.map((grupo, idx) => {
          const chave = grupo.label ?? `grupo-${idx}`
          const temAtivo = grupo.items.some((i) => i.url === location.pathname)
          const aberto = !grupo.label || temAtivo || gruposAbertos[chave] === true
          const GrupoIcone = grupo.icon
          return (
          <SidebarGroup key={chave} className="py-0.5">
            {grupo.label && (
              <button
                type="button"
                onClick={() => alternarGrupo(chave, !aberto)}
                aria-expanded={aberto}
                className={
                  "erp-grupo flex h-9 w-full items-center gap-2.5 rounded-md px-3 text-left text-[0.85rem] font-medium transition-colors group-data-[collapsible=icon]:hidden " +
                  (temAtivo ? "text-sidebar-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground")
                }
              >
                {GrupoIcone && <GrupoIcone className="size-[17px] shrink-0" strokeWidth={1.75} />}
                <span className="flex-1 truncate">{grupo.label}</span>
                <ChevronDown className={"size-4 shrink-0 opacity-60 transition-transform " + (aberto ? "rotate-180" : "")} />
              </button>
            )}
            <SidebarGroupContent className={(aberto ? "" : "hidden ") + "group-data-[collapsible=icon]:block"}>
              <SidebarMenu className="gap-0.5">
                {grupo.items.map((item) => {
                  const ativo = location.pathname === item.url
                  return (
                    <SidebarMenuItem key={item.title} className="relative">
                      {/* Indicador de seleção: um ponto luminoso que nasce do
                          centro do item (scale) com um leve halo, em vez da
                          barrinha reta anterior — sensação mais orgânica de
                          "acender", não de retângulo azul comum. */}
                      <SidebarMenuButton
                        asChild
                        isActive={ativo}
                        tooltip={item.title}
                        className={itemClass + (grupo.label ? " erp-subitem" : "")}
                      >
                        <Link to={item.url}>
                          <item.icon strokeWidth={ativo ? 2 : 1.75} />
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
          )
        })}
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
