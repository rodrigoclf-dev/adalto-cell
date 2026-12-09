import { createContext, useContext, useEffect, useMemo, useState } from "react"
import { supabase } from "@/lib/supabase"

const AuthContext = createContext(undefined)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    // Verifica se já existe uma sessão salva (usuário continua logado
    // mesmo depois de fechar e abrir o navegador de novo)
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setCarregando(false)
    })

    // Fica de olho em qualquer mudança de login/logout, em qualquer aba
    const { data: listener } = supabase.auth.onAuthStateChange((_evento, session) => {
      setSession(session)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  async function entrar(email, senha) {
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    return { error }
  }

  async function sair() {
    // Limpa qualquer modo de acesso administrativo temporário antes
    // de encerrar a sessão (no-op para usuários comuns: a RPC retorna
    // erro "somente superadmins", ignorado aqui).
    try {
      await supabase.rpc("superadmin_encerrar_acesso_empresa")
    } catch {
      // usuário comum ou sem acesso ativo — segue o logout
    }
    await supabase.auth.signOut()
    // Garante que o estado local é limpo imediatamente (a mudança de
    // `usuario` → null derruba o painel e redireciona para /login).
    setSession(null)
  }

  // O Supabase renova o login sozinho (e avisa ao voltar pra aba). Cada aviso trazia um
  // "usuário novo" e o site inteiro recarregava (parecia F5). Só muda se for OUTRA pessoa.
  const idUsuario = session?.user?.id ?? null
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const usuario = useMemo(() => session?.user ?? null, [idUsuario])

  return (
    <AuthContext.Provider value={{ session, usuario, carregando, entrar, sair }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const contexto = useContext(AuthContext)
  if (contexto === undefined) {
    throw new Error("useAuth precisa ser usado dentro de um AuthProvider")
  }
  return contexto
}
