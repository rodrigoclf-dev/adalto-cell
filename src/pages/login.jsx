import { useEffect, useState } from "react"
import { Navigate, useLocation, Link } from "react-router-dom"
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
  const [mensagem, setMensagem] = useState("")
  const [recuperandoSenha, setRecuperandoSenha] = useState(false)
  const [logoUrl, setLogoUrl] = useState(null)
  const [nomeLoja, setNomeLoja] = useState("Loja Cell")

  useEffect(() => {
    supabase
      .rpc("obter_configuracoes_login")
      .then(({ data }) => {
        const config = Array.isArray(data) ? data[0] : data
        if (config?.logo_url) setLogoUrl(config.logo_url)
        if (config?.nome_loja) setNomeLoja(config.nome_loja)
      })
      .catch(() => {})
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

  async function handleRecuperarSenha() {
    setErro("")
    setMensagem("")
    if (!email.trim()) {
      setErro("Informe seu e-mail para receber o link de recuperação.")
      return
    }
    setRecuperandoSenha(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    })
    setRecuperandoSenha(false)
    if (error) {
      setErro("Não foi possível enviar o link. Tente novamente.")
      return
    }
    setMensagem("Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha.")
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      {/* Glows decorativos de fundo, na cor de sinal do sistema */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-[color-mix(in_srgb,var(--signal)_22%,transparent)] blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[color-mix(in_srgb,var(--people)_18%,transparent)] blur-[120px]" />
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
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-[linear-gradient(135deg,var(--signal-2),var(--signal))] shadow-[0_0_32px_-4px_color-mix(in_srgb,var(--signal)_65%,transparent)]">
            {logoUrl ? (
              <img src={logoUrl} alt={nomeLoja} className="h-full w-full object-cover" />
            ) : (
              <span className="brand-orb" style={{ width: 22, height: 22 }} />
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
              {nomeLoja}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">Oficina Tech</p>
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
            {mensagem && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-500">
                {mensagem}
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

            <button
              type="button"
              onClick={handleRecuperarSenha}
              disabled={recuperandoSenha}
              className="text-center text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-60"
            >
              {recuperandoSenha ? "Enviando link..." : "Esqueci minha senha"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Acesso restrito · {nomeLoja}
        </p>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Não possui uma conta?{" "}
          <Link to="/cadastro" className="font-medium text-foreground transition-colors hover:underline">
            Criar empresa
          </Link>
        </p>
        <p className="mt-8 text-center text-[0.7rem] text-muted-foreground/70">
          Oficina Tech · feito por{" "}
          <a href="https://rodrigo-celestino-portfolio.vercel.app" target="_blank" rel="noreferrer" className="font-semibold text-muted-foreground transition-colors hover:text-foreground">
            RC
          </a>
        </p>
      </div>
    </div>
  )
}
