import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function RedefinirSenha() {
  const navigate = useNavigate()
  const [senha, setSenha] = useState("")
  const [confirmacao, setConfirmacao] = useState("")
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [pronto, setPronto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [sucesso, setSucesso] = useState(false)

  useEffect(() => {
    let ativo = true
    supabase.auth.getSession().then(({ data }) => {
      if (ativo && data.session) setPronto(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (ativo && evento === "PASSWORD_RECOVERY" && sessao) setPronto(true)
    })
    return () => {
      ativo = false
      listener.subscription.unsubscribe()
    }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setErro("")
    if (senha.length < 8) return setErro("Use uma senha com pelo menos 8 caracteres.")
    if (senha !== confirmacao) return setErro("As senhas não conferem.")
    setEnviando(true)
    const { error } = await supabase.auth.updateUser({ password: senha })
    setEnviando(false)
    if (error) return setErro("O link é inválido ou expirou. Solicite uma nova recuperação.")
    setSucesso(true)
  }

  if (sucesso) {
    return <Mensagem titulo="Senha atualizada" descricao="Sua senha foi redefinida com sucesso." acao="Ir para o login" onClick={() => navigate("/login", { replace: true })} />
  }
  if (!pronto) {
    return <Mensagem titulo="Link de recuperação inválido ou expirado" descricao="Solicite um novo link pelo login. Abra o link no mesmo navegador e use-o uma única vez." acao="Voltar ao login" onClick={() => navigate("/login", { replace: true })} />
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-8 shadow-2xl">
        <div><h1 className="text-2xl font-semibold">Redefinir senha</h1><p className="mt-1 text-sm text-muted-foreground">Escolha uma nova senha para sua conta.</p></div>
        <div className="space-y-2"><Label htmlFor="nova-senha">Nova senha</Label><div className="relative"><KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input id="nova-senha" type={mostrarSenha ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)} className="pl-10 pr-10" autoComplete="new-password" /><button type="button" onClick={() => setMostrarSenha(!mostrarSenha)} className="absolute right-3 top-3 text-muted-foreground">{mostrarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>
        <div className="space-y-2"><Label htmlFor="confirmar-senha">Confirmar nova senha</Label><Input id="confirmar-senha" type={mostrarSenha ? "text" : "password"} value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} autoComplete="new-password" /></div>
        {erro && <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}
        <Button type="submit" className="w-full" disabled={enviando}>{enviando ? <><Loader2 className="h-4 w-4 animate-spin" /> Atualizando...</> : "Atualizar senha"}</Button>
      </form>
    </div>
  )
}

function Mensagem({ titulo, descricao, acao, onClick }) {
  return <div className="flex min-h-screen items-center justify-center bg-background p-4"><div className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-8 text-center shadow-2xl"><CheckCircle2 className="mx-auto h-10 w-10 text-muted-foreground" /><h1 className="text-xl font-semibold">{titulo}</h1><p className="text-sm text-muted-foreground">{descricao}</p><Button onClick={onClick} className="w-full">{acao}</Button><Link to="/login" className="block text-xs text-muted-foreground hover:underline">Voltar</Link></div></div>
}
