import { useEffect, useState } from "react"
import { Navigate, useLocation } from "react-router-dom"
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function Login() {
  const { usuario, entrar } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState("")
  const [senha, setSenha] = useState("")
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [logoUrl, setLogoUrl] = useState(null)
  const [nomeLoja, setNomeLoja] = useState("Loja Cell")

  useEffect(() => {
    supabase
      .from("configuracoes")
      .select("logo_url, nome_loja")
      .eq("id", 1)
      .single()
      .then(({ data }) => {
        if (data?.logo_url) setLogoUrl(data.logo_url)
        if (data?.nome_loja) setNomeLoja(data.nome_loja)
      })
  }, [])

  // Já logado? Manda direto pra onde a pessoa tentou ir (ou pro dashboard)
  if (usuario) {
    const destino = location.state?.from?.pathname || "/"
    return <Navigate to={destino} replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setErro("")
    setEnviando(true)

    const { error } = await entrar(email, senha)

    if (error) {
      setErro("E-mail ou senha incorretos.")
      setEnviando(false)
    }
    // Se der certo, o AuthProvider atualiza o estado e o redirecionamento
    // acima cuida do resto — não precisa fazer nada aqui.
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      {/* Glows decorativos de fundo, na cor de sinal do sistema */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-[hsl(221_85%_55%/0.22)] blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[hsl(191_90%_50%/0.16)] blur-[120px]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      <div className="relative w-full max-w-md">
        {/* Marca */}
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-[linear-gradient(135deg,var(--signal-2),var(--signal))] shadow-[0_0_32px_-4px_hsl(221_85%_55%/0.65)]">
            {logoUrl ? (
              <img src={logoUrl} alt={nomeLoja} className="h-full w-full object-cover" />
            ) : (
              <span className="signal-bars h-6 text-white">
                <span></span><span></span><span></span><span></span>
              </span>
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
              {nomeLoja}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">Painel de gestão</p>
          </div>
        </div>

        {/* Card de login */}
        <div className="trace-line relative rounded-2xl border border-border bg-card/80 p-8 shadow-2xl shadow-black/20 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email" className="text-sm">E-mail</Label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="seuemail@exemplo.com"
                  className="h-14 pl-11 text-base"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  autoFocus
                  required
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="senha" className="text-sm">Senha</Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="senha"
                  type={mostrarSenha ? "text" : "password"}
                  placeholder="••••••••"
                  className="h-14 pl-11 pr-11 text-base"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                  tabIndex={-1}
                >
                  {mostrarSenha ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {erro && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {erro}
              </div>
            )}

            <Button type="submit" variant="signal" className="mt-2 h-14 w-full text-base font-medium" disabled={enviando}>
              {enviando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Entrando...
                </>
              ) : (
                "Entrar"
              )}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Acesso restrito · {nomeLoja}
        </p>
      </div>
    </div>
  )
}
