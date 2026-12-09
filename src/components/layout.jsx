import { Moon, Sun, LogOut, User, Crown, Loader2, Snowflake } from "lucide-react"
import { FundoLoja, Luzinhas } from "@/components/fundo-loja"
import { useNatal, salvarPreferenciaNatal } from "@/lib/natal"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/contexts/theme-context"
import { useAuth } from "@/contexts/auth-context"
import { useOperador } from "@/contexts/operador-context"
import { NotificationCenter } from "@/components/notification-center"
import { GlobalSearch } from "@/components/global-search"

export function Layout({ children }) {
  const { theme, toggleTheme } = useTheme()
  const { sair } = useAuth()
  const { operador, carregandoEquipe } = useOperador()
  const natal = useNatal()

  if (carregandoEquipe) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <SidebarProvider>
      <FundoLoja />
      <AppSidebar />
      <SidebarInset className="app-inset">
        <header className="app-topbar trace-line sticky top-0 z-10 mx-2 mt-2 flex h-16 items-center gap-2 border border-border/60 bg-background/78 px-3 sm:gap-3 sm:px-5 lg:px-7 glass-panel sm:mx-3 sm:mt-3">
          {natal && <Luzinhas className="absolute inset-x-4 -top-1 text-foreground" />}
          <SidebarTrigger className="rounded-full transition-colors duration-150 hover:bg-accent hover:text-accent-foreground" />
          <GlobalSearch />
          {/* Identidade automática: quem está logado, ponto. Não é mais uma
              escolha — vem do próprio vínculo do usuário autenticado com a
              empresa atual (usuarios_empresas), não existe seletor de
              "quem sou eu" nem lista de outras pessoas pra clicar aqui. */}
          {operador && (
            <div className="hidden md:flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-muted-foreground">
              {operador.papel === "Dono" ? <Crown className="h-4 w-4 text-people" /> : <User className="h-4 w-4" />}
              <span className="text-sm font-medium text-foreground">{operador.nome}</span>
              <span className="hidden lg:inline text-xs text-muted-foreground">({operador.papel})</span>
            </div>
          )}
          <div className="mx-0.5 hidden h-6 w-px bg-border md:block" />
          <NotificationCenter />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => salvarPreferenciaNatal(natal ? "desligado" : "ligado")}
            title={natal ? "Desligar o clima de Natal" : "Ligar o clima de Natal"}
            className={`rounded-full transition-colors duration-150 shrink-0 ${natal ? "text-[hsl(356_75%_58%)]" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Snowflake className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full text-muted-foreground transition-colors duration-150 hover:text-foreground shrink-0">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={sair} title="Sair" className="rounded-full text-muted-foreground transition-colors duration-150 hover:text-destructive shrink-0">
            <LogOut className="h-4 w-4" />
          </Button>
        </header>
        <main className="app-main flex-1 overflow-x-hidden px-4 py-5 sm:px-6 sm:py-6 lg:px-7 lg:py-7 xl:px-8 xl:py-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}
