import { createContext, useContext, useState } from "react"
import { usePodeVerCustoLucro } from "@/contexts/operador-context"

const CustoVisibilityContext = createContext(undefined)

// Provider único, colocado no App.jsx, envolvendo tudo. Assim o estado
// "custo visível ou não" é o mesmo em Vendas, Produtos, Agenda, etc.
//
// IMPORTANTE: isto NÃO é mais só um toggle visual solto. `custoVisivel`
// agora sempre depende de `podeVer` (permissão real, vinda do papel do
// operador). Quem não tem permissão nunca vê custo/lucro, mesmo que tente
// forçar o estado — e `setCustoVisivel` também não tem efeito nesse caso.
// Isso continua sendo só a camada de UX: os dados de custo/margem que a
// tela usa vêm de tabelas já protegidas por RLS, então quem não pode ver
// tampouco recebe esses campos do banco quando isso for reforçado lá.
export function CustoVisibilityProvider({ children }) {
  const podeVer = usePodeVerCustoLucro()
  const [ocultoManualmente, setOcultoManualmente] = useState(false)

  const custoVisivel = podeVer && !ocultoManualmente

  function setCustoVisivel(valorOuFn) {
    if (!podeVer) return // sem permissão, alternar não faz nada
    setOcultoManualmente((ocultoAtual) => {
      const visivelAtual = !ocultoAtual
      const novoVisivel = typeof valorOuFn === "function" ? valorOuFn(visivelAtual) : valorOuFn
      return !novoVisivel
    })
  }

  return (
    <CustoVisibilityContext.Provider value={{ custoVisivel, setCustoVisivel, podeAlternar: podeVer }}>
      {children}
    </CustoVisibilityContext.Provider>
  )
}

// Hook pra usar em qualquer componente: const { custoVisivel } = useCustoVisibility()
export function useCustoVisibility() {
  const ctx = useContext(CustoVisibilityContext)
  if (!ctx) {
    throw new Error("useCustoVisibility precisa ser usado dentro de <CustoVisibilityProvider>")
  }
  return ctx
}