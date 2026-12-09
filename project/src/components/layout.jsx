import { Search, Moon, Sun, LogOut, ChevronDown, User, Crown } from "lucide-react"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/contexts/theme-context"
import { useAuth } from "@/contexts/auth-context"
import { OPERADORES, useOperador } from "@/contexts/operador-context"
import { OperadorPicker } from "@/components/operador-picker"
import { NotificationCenter } from "@/components/notification-center"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function Layout({ children }) {
  const { theme, toggleTheme } = useTheme()
  const { sair } = useAuth()
  const { operador, definirOperador } = useOperador()

  if (!operador) {
    return <OperadorPicker />
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="trace-line sticky top-0 z-10 flex h-14 items-center gap-2 sm:gap-4 border-b bg-background/80 px-3 sm:px-4 glass-panel">
          <SidebarTrigger />
          <div className="relative flex-1 min-w-0 max-w-sm">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar..." className="pl-8 bg-muted/40 w-full" />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="shrink-0 gap-1.5 px-2 text-muted-foreground hover:text-foreground">
                {operador.papel === "Dono" ? <Crown className="h-4 w-4 text-violet-500" /> : <User className="h-4 w-4" />}
                <span className="hidden sm:inline text-sm font-medium text-foreground">{operador.nome}</span>
                <ChevronDown className="h-3 w-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {OPERADORES.map((op) => (
                <DropdownMenuItem key={op.id} onClick={() => definirOperador(op.id)}>
                  {op.papel === "Dono" ? <Crown className="h-4 w-4 mr-2 text-violet-500" /> : <User className="h-4 w-4 mr-2" />}
                  {op.nome} <span className="ml-1 text-xs text-muted-foreground">({op.papel})</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <NotificationCenter />
          <Button variant="ghost" size="icon" onClick={toggleTheme} className="text-muted-foreground hover:text-foreground shrink-0">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={sair} title="Sair" className="text-muted-foreground hover:text-destructive shrink-0">
            <LogOut className="h-4 w-4" />
          </Button>
        </header>
        <main className="flex-1 p-3 sm:p-6 overflow-x-hidden">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}
