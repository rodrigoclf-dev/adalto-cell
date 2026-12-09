import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Eye, EyeOff, Loader2, Lock, Mail, Store, User, Phone, Building2, CheckCircle2, ArrowLeft, Tag } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const CATEGORIAS_EMPRESA = ["Loja", "Assistência Técnica", "Restaurante", "Bar/Boteco", "Serviços", "Outro"]

export function Cadastro() {
  const navigate = useNavigate()
  const [nomeEmpresa, setNomeEmpresa] = useState("")
  const [categoria, setCategoria] = useState("Loja")
  const [nomeResponsavel, setNomeResponsavel] = useState("")
  const [telefone, setTelefone] = useState("")
  const [email, setEmail] = useState("")
  const [senha, setSenha] = useState("")
  const [confirmarSenha, setConfirmarSenha] = useState("")
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [sucesso, setSucesso] = useState("")

  function validar() {
    if (!nomeEmpresa.trim() || nomeEmpresa.trim().length < 2) {
      setErro("Informe o nome da empresa (mínimo 2 caracteres).")
      return false
    }
    if (!nomeResponsavel.trim()) {
      setErro("Informe o nome do responsável.")
      return false
    }
    if (!telefone.trim() || telefone.replace(/\D/g, "").length < 10) {
      setErro("Informe um telefone/WhatsApp válido com DDD.")
      return false
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErro("Informe um e-mail válido.")
      return false
    }
    if (senha.length < 6) {
      setErro("A senha deve ter no mínimo 6 caracteres.")
      return false
    }
    if (senha !== confirmarSenha) {
      setErro("As senhas não conferem.")
      return false
    }
    return true
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setErro("")
    setSucesso("")

    if (!validar()) return

    setEnviando(true)

    try {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password: senha,
        options: {
          data: {
            nome_empresa: nomeEmpresa.trim(),
            nome_responsavel: nomeResponsavel.trim(),
            telefone: telefone.trim(),
            categoria,
          },
        },
      })

      if (signUpError) {
        setErro(signUpError.message ?? "Não foi possível criar a conta.")
        setEnviando(false)
        return
      }

      // Os dados do cadastro estão nos metadados seguros da conta no Auth.
      // Isso sobrevive ao clique no e-mail de confirmação em outro navegador/dispositivo.
      if (!signUpData.session) {
        setSucesso(
          "Conta criada! Verifique seu e-mail para confirmar sua conta. Depois de confirmar, faça login para continuar."
        )
        setEnviando(false)
        return
      }

      // Sessão ativa — podemos chamar a RPC para criar a empresa pendente.
      const { error: rpcError } = await supabase.rpc("cadastrar_nova_empresa", {
        p_nome_empresa: nomeEmpresa.trim(),
        p_dados_responsavel: { nome: nomeResponsavel.trim(), telefone: telefone.trim() },
        p_categoria: categoria,
      })

      if (rpcError) {
        setErro(rpcError.message ?? "Erro ao cadastrar a empresa.")
        setEnviando(false)
        return
      }

      // Empresa criada como pendente — manda pra tela de aguardo.
      setSucesso("Empresa cadastrada com sucesso! Aguardando aprovação.")
      setEnviando(false)
      navigate("/empresa-pendente", { replace: true })
    } catch {
      setErro("Ocorreu um erro inesperado. Tente novamente.")
      setEnviando(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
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
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--signal-2),var(--signal))] shadow-[0_0_32px_-4px_color-mix(in_srgb,var(--signal)_65%,transparent)]">
            <span className="brand-orb" style={{ width: 22, height: 22 }} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
              Criar sua empresa
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">Cadastre-se no painel de gestão</p>
          </div>
        </div>

        <div className="trace-line relative rounded-2xl border border-border bg-card/80 p-8 shadow-2xl shadow-black/20 backdrop-blur-sm">
          {sucesso ? (
            <div className="space-y-4 py-6 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <p className="text-sm text-muted-foreground">{sucesso}</p>
              <Button
                type="button"
                variant="outline"
                className="mt-2 w-full"
                onClick={() => navigate("/login", { replace: true })}
              >
                Ir para o login
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="nomeEmpresa" className="text-sm">Nome da empresa</Label>
                <div className="relative">
                  <Store className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="nomeEmpresa"
                    type="text"
                    placeholder="Ex.: Tech Cell"
                    className="h-12 pl-11 text-base"
                    value={nomeEmpresa}
                    onChange={(e) => setNomeEmpresa(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="categoria" className="text-sm">Categoria da empresa</Label>
                <Select value={categoria} onValueChange={setCategoria}>
                  <SelectTrigger id="categoria" className="h-12">
                    <Tag className="mr-2 h-4 w-4 text-muted-foreground" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIAS_EMPRESA.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="nomeResponsavel" className="text-sm">Responsável</Label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="nomeResponsavel"
                    type="text"
                    placeholder="Seu nome completo"
                    className="h-12 pl-11 text-base"
                    value={nomeResponsavel}
                    onChange={(e) => setNomeResponsavel(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="telefone" className="text-sm">Telefone / WhatsApp</Label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="telefone"
                    type="tel"
                    placeholder="(00) 90000-0000"
                    className="h-12 pl-11 text-base"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="email" className="text-sm">E-mail</Label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="seuemail@exemplo.com"
                    className="h-12 pl-11 text-base"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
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
                    placeholder="Mínimo 6 caracteres"
                    className="h-12 pl-11 pr-11 text-base"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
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

              <div className="flex flex-col gap-2">
                <Label htmlFor="confirmarSenha" className="text-sm">Confirmar senha</Label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="confirmarSenha"
                    type={mostrarSenha ? "text" : "password"}
                    placeholder="Repita a senha"
                    className="h-12 pl-11 text-base"
                    value={confirmarSenha}
                    onChange={(e) => setConfirmarSenha(e.target.value)}
                    required
                  />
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
                    Criando conta...
                  </>
                ) : (
                  <>
                    <Building2 className="h-4 w-4" />
                    Criar empresa
                  </>
                )}
              </Button>

              <button
                type="button"
                onClick={() => navigate("/login", { replace: true })}
                className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar para o login
              </button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Já possui uma conta?{" "}
          <Link to="/login" className="font-medium text-foreground hover:underline">
            Entrar
          </Link>
        </p>
      </div>
    </div>
  )
}
