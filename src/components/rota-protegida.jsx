import { Navigate, useLocation } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import { useEmpresa } from "@/contexts/empresa-context"

export function RotaProtegida({ children }) {
  const { usuario, carregando: carregandoAuth } = useAuth()
  const { empresaId, empresa, eSuperAdmin, emAcessoSuperAdmin, carregandoEmpresa } = useEmpresa()
  const location = useLocation()

  // 1. Auth ainda carregando → loading.
  if (carregandoAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  // 2. Empresa-context ainda carregando → loading.
  //    Enquanto carregandoEmpresa === true, `empresa` ainda não é
  //    confiável — não decidimos nenhum redirect neste estado.
  if (carregandoEmpresa) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  // 3. Sem usuário autenticado → /login.
  if (!usuario) {
    // Guarda de onde a pessoa veio, pra mandar ela de volta pra lá
    // depois que fizer login (em vez de sempre cair no dashboard)
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  // 4. SuperAdmin EM MODO DE ACESSO ADMINISTRATIVO
  if (empresa && eSuperAdmin && emAcessoSuperAdmin) {
    return children
  }

  // 5. Sem empresa vinculada:
  if (!empresa) {
    // SuperAdmin fora do modo de acesso → plataforma-admin
    if (eSuperAdmin) {
      return <Navigate to="/plataforma-admin" replace />
    }
    // Usuário comum → pendente
    return <Navigate to="/empresa-pendente" replace />
  }

  // Se SuperAdmin, tem empresa, mas NÃO está em modo de acesso (emAcessoSuperAdmin=false),
  // significa que é um vínculo comum permanente que não deve ser usado (como o "rodr" no seu caso).
  // Redireciona para o painel administrativo para ele escolher acessar corretamente.
  if (eSuperAdmin) {
    return <Navigate to="/plataforma-admin" replace />
  }

  // 6. Empresa pendente/rejeitada/bloqueada → /empresa-pendente.
  if (empresa.status !== "ativa") {
    return <Navigate to="/empresa-pendente" replace />
  }

  // 7. Empresa ativa → libera o sistema normalmente.
  // A empresa atual é uma fronteira de dados: ao trocar de empresa,
  // desmontamos todas as telas internas antes de mostrar a nova. Assim
  // nenhum estado local (listas, filtros ou diálogos) da empresa anterior
  // pode aparecer enquanto as consultas da nova empresa carregam.
  return <div key={empresaId}>{children}</div>
}
