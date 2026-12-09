import { Search, Bell, Command } from "lucide-react"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "./ui"

export function Topbar({ title, subtitle }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-4 px-1">
      <div>
        <h1 className="dp-display text-[19px] font-semibold leading-none text-[var(--dp-text)]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[12.5px] leading-none text-[var(--dp-text-faint)]">{subtitle}</p>}
      </div>

      <button className="dp-input dp-focus-ring group ml-2 flex h-10 flex-1 max-w-sm items-center gap-2 px-3.5 text-left text-[13px] text-[var(--dp-text-faint)]">
        <Search className="h-4 w-4 shrink-0" strokeWidth={1.75} />
        <span className="flex-1">Buscar clientes, produtos, vendas…</span>
        <kbd className="dp-mono hidden items-center gap-0.5 rounded-[6px] bg-[var(--dp-surface)] px-1.5 py-0.5 text-[10px] text-[var(--dp-text-faint)] shadow-[var(--dp-shadow-xs)] sm:inline-flex">
          <Command className="h-2.5 w-2.5" />K
        </kbd>
      </button>

      <div className="ml-auto flex items-center gap-1.5">
        <button className="dp-btn dp-btn-ghost dp-focus-ring relative h-10 w-10 rounded-full p-0">
          <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
          <span className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-[var(--dp-alert)] ring-2 ring-[var(--dp-canvas)]" />
        </button>

        <div className="mx-1 h-6 w-px bg-[var(--dp-border-soft)]" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="dp-focus-ring flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 transition-colors hover:bg-[var(--dp-surface-3)]">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--dp-signal)] text-[11px] font-semibold text-white">
                RS
              </div>
              <span className="hidden text-[13px] font-medium text-[var(--dp-text)] sm:inline">Rodrigo</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <div className="px-3 py-2">
              <p className="text-[13px] font-medium text-[var(--dp-text)]">Rodrigo Souza</p>
              <p className="text-[12px] text-[var(--dp-text-faint)]">Dono · Lojacell</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Meu perfil</DropdownMenuItem>
            <DropdownMenuItem>Preferências</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Sair</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
