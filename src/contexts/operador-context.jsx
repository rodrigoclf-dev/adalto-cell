import { createContext, useContext, useEffect, useRef, useState } from "react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/contexts/auth-context"
import { useEmpresa } from "@/contexts/empresa-context"
import { temPermissao, podeVerCustoLucro } from "@/lib/permissoes"

const OperadorContext = createContext(undefined)

// A partir desta versão, a identidade do "operador" é 100% AUTOMÁTICA:
// vem do usuário autenticado (Supabase Auth) cruzado com o vínculo real
// dele em usuarios_empresas, dentro da empresa atual. NÃO existe mais
// escolha manual de "quem está usando agora" — isso foi removido de
// propósito, porque permitia a qualquer pessoa logada se apresentar como
// outro membro da equipe (ex.: uma Funcionária aparecendo como "Rodrigo -
// Dono") só pra fins de exibição/atribuição na Auditoria.
//
// localStorage aqui NUNCA decide a identidade — ele é só um cache de
// LEITURA síncrona para o helper de auditoria (que roda fora de React e
// precisa de um valor imediato). Ele é escrito DEPOIS que a identidade
// real já foi determinada por este Provider, nunca antes, e não existe
// nenhuma função para o usuário escolher/sobrescrever esse valor.
const CHAVE_STORAGE = "operador_atual"

function lerOperadorCache() {
  try {
    const raw = localStorage.getItem(CHAVE_STORAGE)
    if (!raw) return null
    const dados = JSON.parse(raw)
    if (dados?.id && dados?.nome) return dados
    return null
  } catch {
    return null
  }
}

export function OperadorProvider({ children }) {
  const { usuario } = useAuth()
  const { empresaId, emAcessoSuperAdmin } = useEmpresa()
  const [equipe, setEquipe] = useState([])
  const [carregandoEquipe, setCarregandoEquipe] = useState(true)

  // cancelado.current evita aplicar o resultado de uma busca antiga quando
  // usuario/empresaId mudam no meio do caminho (troca rápida de empresa, etc).
  const canceladoRef = useRef(false)
  const jaCarregouRef = useRef(false)

  async function carregarEquipe() {
    if (!usuario || !empresaId) {
      setEquipe([])
      setCarregandoEquipe(false)
      return
    }
    // Spinner só na primeira carga (senão o site inteiro some e volta).
    if (!jaCarregouRef.current) setCarregandoEquipe(true)
    const { data, error } = await supabase.rpc("listar_equipe_empresa")
    if (canceladoRef.current) return
    if (error) {
      console.error("Erro ao carregar equipe da empresa:", error.message)
      setEquipe([])
    } else {
      setEquipe(data ?? [])
    }
    jaCarregouRef.current = true
    setCarregandoEquipe(false)
  }

  useEffect(() => {
    canceladoRef.current = false
    carregarEquipe()
    return () => {
      canceladoRef.current = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario, empresaId])

  // Identidade automática: minha própria linha dentro da equipe já
  // carregada. listar_equipe_empresa() é SECURITY DEFINER — não depende de
  // RLS nem de nenhuma escolha do usuário, é o vínculo real dele.
  const meuVinculo = equipe.find((m) => m.usuario_id === usuario?.id) ?? null

  // SuperAdmin em acesso administrativo (emAcessoSuperAdmin, já validado
  // pelo EmpresaProvider via is_superadmin() + acesso_superadmin=true no
  // banco) SEMPRE opera como acesso total, com papel "Dono" — reaproveita
  // a matriz que já existe, sem criar um papel novo. Isso é resolvido de
  // forma síncrona (não espera a linha em `equipe` carregar), então o
  // carregamento inicial nunca passa por um estado intermediário com
  // permissões de Funcionário/restritas: bug anterior era o vínculo
  // administrativo ser criado no banco com papel='Administrador' (valor
  // não reconhecido pela matriz), o que zerava a permissão do SuperAdmin.
  const operador = emAcessoSuperAdmin
    ? {
        id: usuario?.id,
        nome: meuVinculo?.nome_exibicao?.trim() || meuVinculo?.email || usuario?.email || "SuperAdmin",
        papel: "Dono",
      }
    : meuVinculo
      ? {
          id: meuVinculo.usuario_id,
          nome: meuVinculo.nome_exibicao?.trim() || meuVinculo.email,
          papel: meuVinculo.papel,
        }
      : null

  // Mantém o cache síncrono para o helper de auditoria — só espelha o que
  // já foi decidido acima, nunca decide nada por conta própria.
  useEffect(() => {
    try {
      if (operador) {
        localStorage.setItem(CHAVE_STORAGE, JSON.stringify(operador))
      } else {
        localStorage.removeItem(CHAVE_STORAGE)
      }
    } catch {
      // se o navegador bloquear localStorage, só não cacheia — não trava o app
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operador?.id, operador?.nome, operador?.papel])

  return (
    <OperadorContext.Provider value={{ operador, equipe, carregandoEquipe, recarregarEquipe: carregarEquipe }}>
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
// chamar useOperador(). Lê o cache já preenchido acima — não permite
// escolher nem alterar identidade, só ler o que já foi determinado.
export function getOperadorAtual() {
  return lerOperadorCache()
}

// Hook de permissão: sempre deriva do papel real (vindo de
// listar_equipe_empresa(), nunca de localStorage). Enquanto a equipe ainda
// está carregando, nega por padrão (fail-closed) — quem chama deve tratar
// `carregandoEquipe` separadamente para não piscar um redirect indevido.
// Isto é só a camada de UX: a permissão de verdade é sempre reforçada nas
// RLS/RPCs do banco, independente do que este hook retornar.
export function usePermissao(modulo, acao = "ver") {
  const { operador, carregandoEquipe } = useOperador()
  if (carregandoEquipe) return false
  return temPermissao(operador?.papel, modulo, acao)
}

export function usePodeVerCustoLucro() {
  const { operador, carregandoEquipe } = useOperador()
  if (carregandoEquipe) return false
  return podeVerCustoLucro(operador?.papel)
}