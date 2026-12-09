// Clima de Natal: liga sozinho de 1º de dezembro a 6 de janeiro (Dia de Reis).
// Em Configurações dá para deixar sempre ligado ou desligado (vale para este computador/celular).
import { useSyncExternalStore } from "react"

const CHAVE = "loja-natal" // "auto" | "ligado" | "desligado"
const ouvintes = new Set()

export function naEpocaDeNatal(data = new Date()) {
  const mes = data.getMonth() // 0 = janeiro
  return mes === 11 || (mes === 0 && data.getDate() <= 6)
}

export function lerPreferenciaNatal() {
  try {
    return localStorage.getItem(CHAVE) || "auto"
  } catch {
    return "auto"
  }
}

export function salvarPreferenciaNatal(valor) {
  try {
    localStorage.setItem(CHAVE, valor)
  } catch {
    // navegador sem armazenamento: vale só até recarregar
  }
  ouvintes.forEach((f) => f())
}

function natalLigado() {
  const pref = lerPreferenciaNatal()
  if (pref === "ligado") return true
  if (pref === "desligado") return false
  return naEpocaDeNatal()
}

/** true quando o clima de Natal deve aparecer. */
export function useNatal() {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    natalLigado,
    () => false,
  )
}

/** Preferência atual ("auto" | "ligado" | "desligado"), reativa. */
export function usePreferenciaNatal() {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    lerPreferenciaNatal,
    () => "auto",
  )
}
