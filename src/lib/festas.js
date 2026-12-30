// Clima de festa da loja, sozinho pela data:
//   Natal:    1º a 25 de dezembro (neve, luzinhas coloridas, gorro)
//   Ano Novo: 26 de dezembro a 7 de janeiro (fogos, confete dourado, chapéu de festa)
// Em cima, no botão da estrelinha, dá pra desligar ou ligar (vale para este computador/celular).
import { useSyncExternalStore } from "react"

const CHAVE = "loja-natal" // "auto" | "ligado" | "desligado" (nome antigo mantido pra não perder a escolha)
const ouvintes = new Set()

/** "natal" | "anonovo" | null, pela data. */
export function epocaDeFesta(data = new Date()) {
  const mes = data.getMonth() // 0 = janeiro
  const dia = data.getDate()
  if (mes === 11 && dia <= 25) return "natal"
  if ((mes === 11 && dia >= 26) || (mes === 0 && dia <= 7)) return "anonovo"
  return null
}

export function lerPreferenciaFesta() {
  try {
    return localStorage.getItem(CHAVE) || "auto"
  } catch {
    return "auto"
  }
}

export function salvarPreferenciaFesta(valor) {
  try {
    localStorage.setItem(CHAVE, valor)
  } catch {
    // navegador sem armazenamento: vale só até recarregar
  }
  ouvintes.forEach((f) => f())
}

function festaAtual() {
  const pref = lerPreferenciaFesta()
  if (pref === "desligado") return null
  const epoca = epocaDeFesta()
  if (pref === "ligado") return epoca ?? "anonovo"
  return epoca
}

const assinar = (f) => {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}

/** Qual festa mostrar agora: "natal" | "anonovo" | null. */
export function useFesta() {
  return useSyncExternalStore(assinar, festaAtual, () => null)
}
