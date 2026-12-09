import { Navigate, useLocation } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"

export function RotaProtegida({ children }) {
  const { usuario, carregando } = useAuth()
  const location = useLocation()

  if (carregando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!usuario) {
    // Guarda de onde a pessoa veio, pra mandar ela de volta pra lá
    // depois que fizer login (em vez de sempre cair no dashboard)
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}
