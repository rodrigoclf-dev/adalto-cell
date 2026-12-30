import { Moon, Sun, LogOut, User, Crown, Loader2, Snowflake, Sparkles } from "lucide-react"
import { FundoLoja, Luzinhas } from "@/components/fundo-loja"
import { useFesta, salvarPreferenciaFesta, epocaDeFesta } from "@/lib/festas"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/contexts/theme-context"
import { useAuth } from "@/contexts/auth-context"
import { useOperador } from "@/contexts/operador-context"
import { NotificationCenter } from "@/components/notification-center"
import { GlobalSearch } from "@/components/global-search"
import { AjudaTela } from "@/components/ajuda-tela"

export function Layout({ children }) {
  const { theme, toggleTheme } = useTheme()
  const { sair } = useAuth()
  const { operador, carregandoEquipe } = useOperador()
  const festa = useFesta()
  // Qual festa o botão liga/desliga: a da época, ou Ano Novo fora de época.
  const festaDoBotao = festa ?? epocaDeFesta() ?? "anonovo"
  const nomeFesta = festaDoBotao === "natal" ? "Natal" : "Ano Novo"
  const IconeFesta = festaDoBotao === "natal" ? Snowflake : Sparkles
  const corFesta = festaDoBotao === "natal" ? "text-[hsl(356_75%_58%)]" : "text-[hsl(44_92%_50%)]"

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
        <header className="app-topbar sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-border bg-card px-3 sm:gap-3 sm:px-5 lg:px-6">
          {festa && <Luzinhas festa={festa} className="absolute inset-x-4 -top-1 text-foreground" />}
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
          <AjudaTela />
          <NotificationCenter />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => salvarPreferenciaFesta(festa ? "desligado" : "ligado")}
            title={festa ? `Desligar o clima de ${nomeFesta}` : `Ligar o clima de ${nomeFesta}`}
            className={`rounded-full transition-colors duration-150 shrink-0 ${festa ? corFesta : "text-muted-foreground hover:text-foreground"}`}
          >
            <IconeFesta className="h-4 w-4" />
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
