import { useEffect, useState } from "react"
import { Menu, Sparkles, Component, Palette } from "lucide-react"
import { RailSidebar } from "./rail-sidebar"
import { Topbar } from "./topbar"
import { DashboardDemo } from "./dashboard-demo"
import { ComponentGallery } from "./component-gallery"
import "./design-preview.css"

const PAGINAS = {
  dashboard: { title: "Visão geral", subtitle: "Lojacell · loja centro" },
  vendas: { title: "Vendas", subtitle: "Conceito visual — dados fictícios" },
  financeiro: { title: "Financeiro", subtitle: "Conceito visual — dados fictícios" },
  estoque: { title: "Estoque", subtitle: "Conceito visual — dados fictícios" },
  compras: { title: "Compras", subtitle: "Conceito visual — dados fictícios" },
  clientes: { title: "Clientes", subtitle: "Conceito visual — dados fictícios" },
  agenda: { title: "Agenda", subtitle: "Conceito visual — dados fictícios" },
  assistencia: { title: "Assistência", subtitle: "Conceito visual — dados fictícios" },
}

/* ============================================================
   /design-preview
   Laboratório visual isolado para definir a identidade do novo
   ERP. Não usa autenticação, contexto de empresa, permissões ou
   dados reais — é uma rota estática, fora do fluxo do sistema.
   Nada aqui é importado por nenhuma página real.
   ============================================================ */
const PALETAS = [
  { id: "a", label: "A · Neutra sofisticada" },
  { id: "b", label: "B · Neutra quente sofisticada" },
  { id: "c", label: "C · Neutra fria sofisticada" },
]

export function DesignPreview() {
  const [active, setActive] = useState("dashboard")
  const [aba, setAba] = useState("shell") // "shell" | "componentes"
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  // paleta em teste — não interfere em nenhuma outra parte do app,
  // é lida apenas pelo atributo data-dp-palette abaixo
  const [paleta, setPaleta] = useState("a")

  // fecha o drawer mobile ao trocar de módulo
  useEffect(() => { setMobileNavOpen(false) }, [active])

  const pagina = PAGINAS[active] ?? PAGINAS.dashboard

  return (
    <div data-dp-palette={paleta} className="dp-lab dp-field flex h-screen w-full overflow-hidden p-3 gap-3 md:p-4 md:gap-4 xl:p-5 xl:gap-5">
      {/* rail — desktop */}
      <div className="hidden shrink-0 md:block">
        <RailSidebar active={active} onNavigate={setActive} />
      </div>

      {/* rail — drawer mobile */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="absolute inset-0 bg-[hsl(240_20%_12%_/_0.28)] backdrop-blur-[2px]"
            style={{ animation: "dp-rise-in 200ms ease both" }}
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 h-full p-3">
            <RailSidebar active={active} onNavigate={setActive} defaultExpanded showPinToggle={false} />
          </div>
        </div>
      )}

      {/* coluna de conteúdo: recebe toda a largura livre da tela —
          a amplitude vem daqui, não de uma coluna interna estreita */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* o teto de largura vive num único lugar, aplicado a topbar,
            switcher e conteúdo juntos — cresce em telas grandes (até um
            limite confortável) e encolhe naturalmente em telas menores */}
        <div className="mx-auto flex h-full w-full max-w-[1560px] min-h-0 flex-1 flex-col gap-4">
          <div className="flex items-center gap-2">
            <button
              className="dp-btn dp-btn-secondary dp-focus-ring h-10 w-10 shrink-0 p-0 md:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu className="h-[18px] w-[18px]" />
            </button>
            <div className="flex-1">
              <Topbar title={pagina.title} subtitle={pagina.subtitle} />
            </div>
          </div>

          {/* comparador de paletas — troca só os tokens de cor via
              data-dp-palette na raiz; estrutura e componentes são
              exatamente os mesmos nas 3 opções */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 self-start rounded-[var(--dp-radius-pill)] bg-[var(--dp-surface)] p-1 shadow-[var(--dp-shadow-xs)]">
              {PALETAS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPaleta(p.id)}
                  data-active={paleta === p.id}
                  className="dp-labtab dp-focus-ring flex items-center gap-1.5 rounded-[var(--dp-radius-pill)] px-3.5 py-1.5 text-[13px] font-medium"
                  style={{ background: paleta === p.id ? "var(--dp-surface-3)" : "transparent" }}
                >
                  <Palette className="h-3.5 w-3.5" />
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* alterna entre a demonstração do shell/dashboard e a galeria de componentes —
              só existe nesta página de laboratório, não é navegação do produto real */}
          <div className="flex items-center gap-1 self-start rounded-[var(--dp-radius-pill)] bg-[var(--dp-surface)] p-1 shadow-[var(--dp-shadow-xs)]">
            <button
              onClick={() => setAba("shell")}
              data-active={aba === "shell"}
              className="dp-labtab dp-focus-ring flex items-center gap-1.5 rounded-[var(--dp-radius-pill)] px-3.5 py-1.5 text-[13px] font-medium"
              style={{ background: aba === "shell" ? "var(--dp-surface-3)" : "transparent" }}
            >
              <Sparkles className="h-3.5 w-3.5" /> Fundação
            </button>
            <button
              onClick={() => setAba("componentes")}
              data-active={aba === "componentes"}
              className="dp-labtab dp-focus-ring flex items-center gap-1.5 rounded-[var(--dp-radius-pill)] px-3.5 py-1.5 text-[13px] font-medium"
              style={{ background: aba === "componentes" ? "var(--dp-surface-3)" : "transparent" }}
            >
              <Component className="h-3.5 w-3.5" /> Componentes
            </button>
          </div>

          <main className="dp-scroll min-h-0 flex-1 overflow-y-auto">
            {aba === "shell" ? <DashboardDemo /> : <ComponentGallery />}
          </main>
        </div>
      </div>
    </div>
  )
}
