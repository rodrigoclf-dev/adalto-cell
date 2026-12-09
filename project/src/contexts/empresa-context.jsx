import { createContext, useContext, useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/contexts/auth-context"

const EmpresaContext = createContext(undefined)

export function EmpresaProvider({ children }) {
  const { usuario } = useAuth()
  const [empresaId, setEmpresaId] = useState(null)
  const [empresa, setEmpresa] = useState(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    if (!usuario) {
      setEmpresaId(null)
      setEmpresa(null)
      setCarregando(false)
      return
    }

    let cancelado = false

    async function carregarEmpresa() {
      setCarregando(true)
      // Por enquanto cada usuário pertence a uma única empresa (MVP do
      // multiempresa). Se no futuro um usuário puder ter acesso a mais de
      // uma, aqui é o lugar de trocar por um seletor de empresa ativa.
      const { data, error } = await supabase
        .from("usuarios_empresas")
        .select("empresa_id, empresas(id, nome)")
        .eq("usuario_id", usuario.id)
        .limit(1)
        .maybeSingle()

      if (cancelado) return

      if (error) {
        console.error("Erro ao carregar empresa do usuário:", error.message)
        setEmpresaId(null)
        setEmpresa(null)
      } else {
        setEmpresaId(data?.empresa_id ?? null)
        setEmpresa(data?.empresas ?? null)
      }
      setCarregando(false)
    }

    carregarEmpresa()

    return () => {
      cancelado = true
    }
  }, [usuario])

  return (
    <EmpresaContext.Provider value={{ empresaId, empresa, carregando }}>
      {children}
    </EmpresaContext.Provider>
  )
}

export function useEmpresa() {
  const contexto = useContext(EmpresaContext)
  if (contexto === undefined) {
    throw new Error("useEmpresa precisa ser usado dentro de um EmpresaProvider")
  }
  return contexto
}
