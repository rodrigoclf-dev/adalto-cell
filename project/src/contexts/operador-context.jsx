import { createContext, useContext, useEffect, useState } from "react"

const OperadorContext = createContext(undefined)

const CHAVE_STORAGE = "operador_atual"

// Lista fixa de quem usa o sistema. Isso é só pra saber QUEM fez cada ação
// (aparece na Auditoria) — não é um login, o login continua sendo o mesmo
// e-mail/senha de sempre. É só "de quem é a vez" neste computador.
export const OPERADORES = [
  { id: "rodrigo", nome: "Rodrigo", papel: "Funcionário" },
  { id: "josiane", nome: "Josiane", papel: "Funcionária" },
  { id: "adalto", nome: "Adalto", papel: "Dono" },
]

export function OperadorProvider({ children }) {
  const [operadorId, setOperadorId] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_STORAGE)
    } catch {
      return null
    }
  })

  useEffect(() => {
    try {
      if (operadorId) {
        localStorage.setItem(CHAVE_STORAGE, operadorId)
      } else {
        localStorage.removeItem(CHAVE_STORAGE)
      }
    } catch {
      // se o navegador bloquear localStorage, só não persiste — não trava o app
    }
  }, [operadorId])

  const operador = OPERADORES.find((o) => o.id === operadorId) ?? null

  return (
    <OperadorContext.Provider value={{ operador, definirOperador: setOperadorId }}>
      {children}
    </OperadorContext.Provider>
  )
}

export function useOperador() {
  const contexto = useContext(OperadorContext)
  if (contexto === undefined) {
    throw new Error("useOperador precisa ser usado dentro de um OperadorProvider")
  }
  return contexto
}

// Usado fora de componentes React (ex: lib/auditoria.js), onde não dá pra
// chamar useOperador(). Lê direto do localStorage.
export function getOperadorAtual() {
  try {
    const id = localStorage.getItem(CHAVE_STORAGE)
    return OPERADORES.find((o) => o.id === id) ?? null
  } catch {
    return null
  }
}
