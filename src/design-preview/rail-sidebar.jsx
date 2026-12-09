import { useState } from "react"
import {
  LayoutGrid,
  ShoppingCart,
  Boxes,
  Wallet,
  Users,
  Wrench,
  Truck,
  CalendarDays,
  Settings,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "./ui"

/* Módulos reais da loja, cada um com o acento da sua família
   (dinheiro / estoque / pessoas / sinal) — a cor não é decoração,
   ela diz o que aquele módulo "é" dentro do ERP. Discreta sobre um
   fundo claro: aparece só como um toque, nunca como um bloco de cor. */
const ITENS = [
  { id: "dashboard", label: "Visão geral", icon: LayoutGrid, accent: "var(--dp-signal)" },
  { id: "vendas", label: "Vendas", icon: ShoppingCart, accent: "var(--dp-money)" },
  { id: "financeiro", label: "Financeiro", icon: Wallet, accent: "var(--dp-money)" },
  { id: "estoque", label: "Estoque", icon: Boxes, accent: "var(--dp-stock)" },
  { id: "compras", label: "Compras", icon: Truck, accent: "var(--dp-stock)" },
  { id: "clientes", label: "Clientes", icon: Users, accent: "var(--dp-people)" },
  { id: "agenda", label: "Agenda", icon: CalendarDays, accent: "var(--dp-people)" },
  { id: "assistencia", label: "Assistência", icon: Wrench, accent: "var(--dp-people)" },
]

export function RailSidebar({ active, onNavigate, defaultExpanded = false, showPinToggle = true }) {
  const [pinned, setPinned] = useState(defaultExpanded)
  const [hovered, setHovered] = useState(false)
  const expanded = pinned || hovered

  return (
    <TooltipProvider>
      <aside
        className="dp-rail flex h-full flex-col p-2.5"
        data-expanded={expanded}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{ width: expanded ? 208 : 68 }}
      >
        {/* marca */}
        <div className="flex items-center gap-3 px-1.5 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--dp-radius-sm)] bg-[var(--dp-surface-3)]">
            <div className="dp-mark">
              <span /><span /><span /><span />
            </div>
          </div>
          <span className="dp-rail-label dp-display text-[15px] font-semibold text-[var(--dp-text)]">
            Base
          </span>
        </div>

        <div className="my-2.5 h-px w-full bg-[var(--dp-border-soft)]" />

        {/* navegação */}
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto dp-scroll">
          {ITENS.map((item) => {
            const isActive = active === item.id
            const Icon = item.icon
            const button = (
              <button
                key={item.id}
                onClick={() => onNavigate?.(item.id)}
                data-active={isActive}
                className="dp-rail-item dp-focus-ring flex w-full items-center gap-3 rounded-[var(--dp-radius-md)] px-2 py-2.5 text-left"
                style={{ "--dp-accent": item.accent }}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--dp-radius-sm)]"
                  style={{
                    color: isActive ? item.accent : "var(--dp-text-muted)",
                  }}
                >
                  <Icon className="h-[17px] w-[17px]" strokeWidth={1.75} />
                </span>
                <span className="dp-rail-label text-[13.5px] font-medium text-[var(--dp-text)]">
                  {item.label}
                </span>
                <span className="dp-rail-dot ml-auto mr-1 shrink-0" />
              </button>
            )

            if (expanded) return button
            return (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>{button}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            )
          })}
        </nav>

        <div className="my-2.5 h-px w-full bg-[var(--dp-border-soft)]" />

        {/* rodapé: config + perfil + pin */}
        <div className="flex flex-col gap-0.5">
          <button className="dp-rail-item dp-focus-ring flex w-full items-center gap-3 rounded-[var(--dp-radius-md)] px-2 py-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--dp-radius-sm)] text-[var(--dp-text-muted)]">
              <Settings className="h-[17px] w-[17px]" strokeWidth={1.75} />
            </span>
            <span className="dp-rail-label text-[13.5px] font-medium text-[var(--dp-text)]">Configurações</span>
          </button>

          <button
            onClick={() => setPinned((v) => !v)}
            className={cn(
              "dp-rail-item dp-focus-ring w-full items-center gap-3 rounded-[var(--dp-radius-md)] px-2 py-2.5",
              showPinToggle ? "hidden md:flex" : "hidden"
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--dp-radius-sm)] text-[var(--dp-text-muted)]">
              {pinned ? <ChevronsLeft className="h-[17px] w-[17px]" strokeWidth={1.75} /> : <ChevronsRight className="h-[17px] w-[17px]" strokeWidth={1.75} />}
            </span>
            <span className="dp-rail-label text-[13.5px] font-medium text-[var(--dp-text)]">
              {pinned ? "Recolher" : "Fixar aberto"}
            </span>
          </button>

          <div className="mt-1 flex items-center gap-3 rounded-[var(--dp-radius-md)] px-2 py-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--dp-signal)] text-[11px] font-semibold text-white">
              RS
            </div>
            <div className="dp-rail-label leading-tight">
              <p className="text-[13px] font-medium text-[var(--dp-text)]">Rodrigo</p>
              <p className="text-[11.5px] text-[var(--dp-text-faint)]">Dono</p>
            </div>
          </div>
        </div>
      </aside>
    </TooltipProvider>
  )
}
