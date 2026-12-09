import { Navigate } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { useOperador } from "@/contexts/operador-context"
import { temPermissao } from "@/lib/permissoes"

// Segunda camada de proteção de rota, ALÉM da RotaProtegida (que só cuida de
// autenticação/empresa). Esta aqui bloqueia acesso direto pela URL a um
// módulo que o papel do usuário não pode ver — ex.: um Estoquista digitando
// /equipe ou /relatorios na barra de endereço.
//
// Isto é só UX: quem realmente barra a operação é a RLS no banco. Mesmo que
// alguém encontre um jeito de burlar esta tela, o Supabase recusa a
// consulta/gravação do lado do servidor.
export function RequerPermissao({ modulo, acao = "ver", children }) {
  const { operador, carregandoEquipe } = useOperador()

  if (carregandoEquipe) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!temPermissao(operador?.papel, modulo, acao)) {
    return <Navigate to="/" replace />
  }

  return children
}
