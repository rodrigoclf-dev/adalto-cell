// Dados fiscais (preparação pra nota fiscal). Listas, validações e o
// "o que falta" da loja e de cada produto. Não emite nota.
import { supabase } from "@/lib/supabase"

export const REGIMES = [
  { id: "mei", nome: "MEI" },
  { id: "simples", nome: "Simples Nacional" },
  { id: "simples_excesso", nome: "Simples Nacional — excesso de sublimite" },
  { id: "normal", nome: "Regime normal (Lucro Presumido ou Real)" },
]

export const ORIGENS = [
  { id: 0, nome: "0 — Nacional" },
  { id: 1, nome: "1 — Estrangeira, importação direta" },
  { id: 2, nome: "2 — Estrangeira, comprada no Brasil" },
  { id: 3, nome: "3 — Nacional, mais de 40% importado" },
  { id: 4, nome: "4 — Nacional, processo produtivo básico" },
  { id: 5, nome: "5 — Nacional, até 40% importado" },
  { id: 6, nome: "6 — Estrangeira direta, sem similar nacional" },
  { id: 7, nome: "7 — Estrangeira no Brasil, sem similar nacional" },
  { id: 8, nome: "8 — Nacional, mais de 70% importado" },
]

// CSOSN mais usados no Simples Nacional (varejo)
export const CSOSNS = [
  { id: "102", nome: "102 — Sem crédito de ICMS (o mais comum)" },
  { id: "103", nome: "103 — Isento pra faixa de receita" },
  { id: "300", nome: "300 — Imune" },
  { id: "400", nome: "400 — Não tributada" },
  { id: "500", nome: "500 — ICMS já cobrado antes (substituição tributária)" },
  { id: "900", nome: "900 — Outros" },
]

export const CFOPS = [
  { id: "5102", nome: "5102 — Venda de mercadoria comprada de terceiros (mais comum)" },
  { id: "5405", nome: "5405 — Venda com ICMS já pago por substituição tributária" },
  { id: "5101", nome: "5101 — Venda de produção própria" },
  { id: "5933", nome: "5933 — Prestação de serviço (ISS)" },
]

export const UNIDADES = ["UN", "PC", "CX", "KIT", "PAR", "KG", "M"]

// NCMs comuns numa loja de celular/assistência — só sugestão, confirme com o contador.
export const NCMS_SUGERIDOS = [
  { ncm: "85171300", nome: "Celular (smartphone)" },
  { ncm: "85177900", nome: "Peças de celular (tela, display, placa)" },
  { ncm: "85076000", nome: "Bateria de lítio" },
  { ncm: "85044010", nome: "Carregador / fonte" },
  { ncm: "85444200", nome: "Cabo USB com conector" },
  { ncm: "85183000", nome: "Fone de ouvido" },
  { ncm: "39269090", nome: "Capinha de plástico / silicone" },
  { ncm: "70071900", nome: "Película de vidro" },
  { ncm: "85234910", nome: "Cartão de memória / pendrive" },
  { ncm: "85176299", nome: "Smartwatch / acessório conectado" },
]

const soDigitos = (v) => String(v ?? "").replace(/\D/g, "")

export function cnpjValido(v) {
  const c = soDigitos(v)
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false
  const calc = (base) => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const soma = [...base].reduce((s, d, i) => s + Number(d) * pesos[i], 0)
    const r = soma % 11
    return r < 2 ? 0 : 11 - r
  }
  const d1 = calc(c.slice(0, 12))
  const d2 = calc(c.slice(0, 12) + d1)
  return c.endsWith(`${d1}${d2}`)
}

/** O que falta nos dados da loja pra emitir nota. */
export function pendenciasLoja(cfg) {
  const f = []
  if (!cfg) return ["Dados da loja não carregados"]
  if (!cnpjValido(cfg.cnpj)) f.push("CNPJ válido")
  if (!String(cfg.razao_social ?? "").trim()) f.push("Razão social")
  if (!cfg.regime_tributario) f.push("Regime tributário")
  if (cfg.regime_tributario !== "mei" && !String(cfg.inscricao_estadual ?? "").trim()) f.push("Inscrição estadual (ou \"ISENTO\")")
  if (soDigitos(cfg.cep).length !== 8) f.push("CEP")
  if (!String(cfg.logradouro ?? "").trim()) f.push("Rua")
  if (!String(cfg.numero ?? "").trim()) f.push("Número")
  if (!String(cfg.bairro ?? "").trim()) f.push("Bairro")
  if (!String(cfg.municipio ?? "").trim()) f.push("Cidade")
  if (soDigitos(cfg.codigo_municipio).length !== 7) f.push("Código IBGE da cidade")
  if (!/^[A-Z]{2}$/.test(String(cfg.uf ?? ""))) f.push("UF")
  return f
}

/** O que falta num produto pra ir na nota. */
export function pendenciasProduto(p) {
  const f = []
  if (soDigitos(p.ncm).length !== 8) f.push("NCM")
  if (!/^\d{4}$/.test(String(p.cfop ?? ""))) f.push("CFOP")
  if (p.origem == null || p.origem === "") f.push("Origem")
  if (!p.csosn) f.push("CSOSN/CST")
  return f
}

/** Busca o endereço pelo CEP (ViaCEP, grátis). Também traz o código IBGE. */
export async function buscarCep(cep) {
  const c = soDigitos(cep)
  if (c.length !== 8) return { erro: "CEP precisa ter 8 números." }
  try {
    const r = await fetch(`https://viacep.com.br/ws/${c}/json/`)
    const d = await r.json()
    if (d.erro) return { erro: "CEP não encontrado." }
    return { data: { logradouro: d.logradouro, bairro: d.bairro, municipio: d.localidade, uf: d.uf, codigo_municipio: d.ibge } }
  } catch {
    return { erro: "Não deu pra buscar o CEP agora." }
  }
}

/** Aplica os mesmos dados fiscais em vários produtos (de 50 em 50). */
export async function aplicarFiscalEmLote(ids, campos) {
  const limpo = Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined && v !== ""))
  if (!ids.length || !Object.keys(limpo).length) return { erro: "Nada pra aplicar." }
  for (let i = 0; i < ids.length; i += 50) {
    const { error } = await supabase.from("produtos").update(limpo).in("id", ids.slice(i, i + 50))
    if (error) return { erro: error.message, feitos: i }
  }
  return { erro: null, feitos: ids.length }
}
