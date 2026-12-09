// Rastreio do conserto: o cliente acompanha a OS pelo celular e aprova/recusa o orçamento.
import { supabase } from "@/lib/supabase"

const msg = (error, padrao) => (error ? (/[áéíóúãç]/i.test(error.message ?? "") ? error.message : padrao) : null)

export async function carregarRastreio(codigo) {
  const { data, error } = await supabase.rpc("rastreio_os", { p_codigo: codigo })
  return { data: error ? null : data, erro: msg(error, "Não foi possível abrir o acompanhamento.") }
}

export async function responderOrcamento(codigo, aprovado) {
  const { data, error } = await supabase.rpc("responder_orcamento", { p_codigo: codigo, p_aprovado: aprovado })
  return { data: error ? null : data, erro: msg(error, "Não foi possível responder. Tente de novo.") }
}

export const linkRastreio = (codigo) => `${window.location.origin}/acompanhar/${codigo}`

/** Link do WhatsApp do CLIENTE com a mensagem pronta do acompanhamento. */
export function zapAcompanhamento(os, nomeLoja = "Adalto Cell") {
  const d = String(os.clienteTelefone ?? "").replace(/\D/g, "")
  if (d.length < 10) return null
  const n = d.startsWith("55") && d.length >= 12 ? d : `55${d}`
  const primeiro = String(os.clienteNome ?? "").trim().split(" ")[0]
  const texto = `Olá${primeiro ? ` ${primeiro}` : ""}! Aqui é da ${nomeLoja} 📱\n\nVocê pode acompanhar o conserto do seu ${os.aparelho} por este link${os.valorOrcado > 0 ? " e aprovar o orçamento por lá mesmo" : ""}:\n${linkRastreio(os.rastreio)}`
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`
}
