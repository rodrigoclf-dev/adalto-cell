import { createContext, useContext, useState } from "react"

const CustoVisibilityContext = createContext(undefined)

// Provider único, colocado no App.jsx, envolvendo tudo. Assim o estado
// "custo visível ou não" é o mesmo em Vendas, Produtos, Agenda, etc.
export function CustoVisibilityProvider({ children }) {
  const [custoVisivel, setCustoVisivel] = useState(true)

  return (
    <CustoVisibilityContext.Provider value={{ custoVisivel, setCustoVisivel }}>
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