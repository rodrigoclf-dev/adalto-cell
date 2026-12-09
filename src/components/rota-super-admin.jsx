import { useEffect, useState } from "react"
import { Navigate, useLocation } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import { supabase } from "@/lib/supabase"

export function RotaSuperAdmin({ children }) {
  const { usuario, carregando: carregandoAuth } = useAuth()
  const [eSuperAdmin, setESuperAdmin] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const location = useLocation()

  useEffect(() => {
    async function verificarSuperAdmin() {
      if (!usuario) {
        setESuperAdmin(false)
        setCarregando(false)
        return
      }

      try {
        const { data, error } = await supabase.rpc("is_superadmin")
        if (error) {
          console.error("Erro ao verificar superadmin:", error.message)
          setESuperAdmin(false)
        } else {
          setESuperAdmin(!!data)
        }
      } catch {
        setESuperAdmin(false)
      } finally {
        setCarregando(false)
      }
    }

    if (!carregandoAuth) {
      verificarSuperAdmin()
    }
  }, [usuario, carregandoAuth])

  if (carregandoAuth || carregando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          <p className="text-sm text-muted-foreground animate-pulse font-medium">
            Verificando permissões de plataforma...
          </p>
        </div>
      </div>
    )
  }

  if (!usuario) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (!eSuperAdmin) {
    // Não é superadmin? Manda pro dashboard da própria empresa (onde o RotaProtegida cuidará do resto)
    return <Navigate to="/" replace />
  }

  return children
}
