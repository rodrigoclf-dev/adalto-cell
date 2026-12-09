import { User, Crown } from "lucide-react"
import { OPERADORES, useOperador } from "@/contexts/operador-context"

// Tela cheia que pergunta "quem é você" neste computador. Só aparece quando
// ainda ninguém escolheu nesse navegador — depois disso ele lembra sozinho.
// É diferente do login: o login (e-mail/senha) pode ser o mesmo pra todo
// mundo, isso aqui é só pra saber quem registrar na Auditoria.
export function OperadorPicker() {
  const { definirOperador } = useOperador()

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm space-y-6 text-center">
        <div>
          <h1 className="text-xl font-bold">Quem está usando agora?</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Isso é só pra saber quem fez cada ação no sistema neste computador.
          </p>
        </div>
        <div className="space-y-2.5">
          {OPERADORES.map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => definirOperador(op.id)}
              className="flex w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5 text-left transition-colors hover:border-violet-500/50 hover:bg-violet-500/5"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-violet-500">
                {op.papel === "Dono" ? <Crown className="h-5 w-5" /> : <User className="h-5 w-5" />}
              </div>
              <div>
                <p className="font-semibold">{op.nome}</p>
                <p className="text-xs text-muted-foreground">{op.papel}</p>
              </div>
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Pode trocar depois clicando no seu nome no topo da tela.
        </p>
      </div>
    </div>
  )
}
