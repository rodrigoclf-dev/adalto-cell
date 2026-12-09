import { Loader2, User, Crown } from "lucide-react"
import { useOperador } from "@/contexts/operador-context"

// Tela cheia que pergunta "quem é você" neste computador. Só aparece quando
// ainda ninguém escolheu nesse navegador — depois disso ele lembra sozinho.
// É diferente do login: o login (e-mail/senha) pode ser o mesmo pra todo
// mundo, isso aqui é só pra saber quem registrar na Auditoria.
//
// A lista mostrada é a equipe REAL da empresa atual (isolada por empresa
// no backend), não uma lista fixa.
export function OperadorPicker() {
  const { definirOperador, equipe, carregandoEquipe } = useOperador()

  if (carregandoEquipe) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm space-y-6 text-center">
        <div>
          <h1 className="text-xl font-bold">Quem está usando agora?</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Isso é só pra saber quem fez cada ação no sistema neste computador.
          </p>
        </div>

        {equipe.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum usuário ativo encontrado para esta empresa.
          </p>
        ) : (
          <div className="space-y-2.5">
            {equipe.map((membro) => (
              <button
                key={membro.usuario_id}
                type="button"
                onClick={() => definirOperador(membro.usuario_id)}
                className="flex w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5 text-left transition-colors hover:border-violet-500/50 hover:bg-violet-500/5"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-violet-500">
                  {membro.papel === "Dono" ? <Crown className="h-5 w-5" /> : <User className="h-5 w-5" />}
                </div>
                <div>
                  <p className="font-semibold">{membro.nome_exibicao?.trim() || membro.email}</p>
                  <p className="text-xs text-muted-foreground">{membro.papel}</p>
                </div>
              </button>
            ))}
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          Pode trocar depois clicando no seu nome no topo da tela.
        </p>
      </div>
    </div>
  )
}
