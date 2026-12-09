import { createContext, useContext, useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/contexts/auth-context"

const EmpresaContext = createContext(undefined)

const CHAVE_CADASTRO_PENDENTE = "cadastro_pendente"

function lerCadastroPendente() {
  try {
    const raw = sessionStorage.getItem(CHAVE_CADASTRO_PENDENTE)
    if (!raw) return null
    const dados = JSON.parse(raw)
    if (dados?.nome_empresa && typeof dados.nome_empresa === "string") {
      return dados
    }
    return null
  } catch {
    return null
  }
}

function limparCadastroPendente() {
  try {
    sessionStorage.removeItem(CHAVE_CADASTRO_PENDENTE)
  } catch {
    // ignore
  }
}

export function EmpresaProvider({ children }) {
  const { usuario } = useAuth()
  const [empresaId, setEmpresaId] = useState(null)
  const [empresa, setEmpresa] = useState(null)
  const [eSuperAdmin, setESuperAdmin] = useState(false)
  const [emAcessoSuperAdmin, setEmAcessoSuperAdmin] = useState(false)
  // true enquanto uma busca está em andamento
  const [buscando, setBuscando] = useState(true)
  // id do usuário cujos dados já foram calculados (para fechar a janela
  // de race em que o usuário já chegou, mas o fetch ainda não terminou)
  const [dadosCarregadosPara, setDadosCarregadosPara] = useState(null)

  async function carregarEmpresa() {
    if (!usuario) {
      setEmpresaId(null)
      setEmpresa(null)
      setESuperAdmin(false)
      setEmAcessoSuperAdmin(false)
      setDadosCarregadosPara(null)
      setBuscando(false)
      return
    }

    // Tela de carregando só na primeira vez; recargas depois são silenciosas.
    if (dadosCarregadosPara !== usuario.id) setBuscando(true)

    try {
      // 1. Verifica se é superadmin e busca vínculos do usuário em paralelo
      const [superadminRes, empresaRes] = await Promise.all([
        supabase.rpc("is_superadmin"),
        supabase
          .from("usuarios_empresas")
          .select("empresa_id, acesso_superadmin, empresas(id, nome, status, plano, data_vencimento, categoria)")
          .eq("usuario_id", usuario.id)
          .eq("ativo", true)
          .order("acesso_superadmin", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])

      const isSuper = !!superadminRes.data
      setESuperAdmin(isSuper)

      const data = empresaRes.data
      const vinculoAdmin = data?.acesso_superadmin === true ? data : null

      // 2. Se for SuperAdmin e NÃO estiver em acesso administrativo ativo (acesso_superadmin != true):
      //    SuperAdmin não possui empresa permanente obrigatória.
      if (isSuper && !vinculoAdmin) {
        setEmpresaId(null)
        setEmpresa(null)
        setEmAcessoSuperAdmin(false)
        setDadosCarregadosPara(usuario?.id ?? null)
        setBuscando(false)
        return
      }

      // 3. Se for SuperAdmin COM acesso administrativo ativo:
      if (isSuper && vinculoAdmin) {
        const empresaObj = Array.isArray(vinculoAdmin.empresas) ? vinculoAdmin.empresas[0] : vinculoAdmin.empresas
        setEmpresaId(vinculoAdmin.empresa_id ?? null)
        setEmpresa(empresaObj ?? null)
        setEmAcessoSuperAdmin(true)
        setDadosCarregadosPara(usuario?.id ?? null)
        setBuscando(false)
        return
      }

      // 4. Fluxo para usuário comum:
      if (empresaRes.error) {
        console.error("Erro ao carregar empresa do usuário:", empresaRes.error.message)
        setEmpresaId(null)
        setEmpresa(null)
        setEmAcessoSuperAdmin(false)
        return
      }

      const empresaObj = Array.isArray(data?.empresas) ? data.empresas[0] : data?.empresas

      if (!data) {
        // PRIORIDADE 1 — sempre verificada no servidor, nunca só no
        // app_metadata em cache do cliente (que pode estar desatualizado
        // na sessão): existe convite de equipe pendente? Chamamos
        // concluir_convite_equipe() incondicionalmente aqui — ela lê
        // app_metadata direto de auth.users no banco (fonte confiável) e
        // é segura de chamar sempre: se não houver convite, só devolve
        // { vinculado: false } sem nenhum efeito colateral.
        //
        // Só depois de o SERVIDOR confirmar que não há convite pendente é
        // que seguimos para o fluxo de cadastro de empresa nova — nunca
        // o contrário. Isso impede que alguém com convite de equipe acabe
        // criando uma empresa nova (mesmo que o app_metadata do cliente
        // esteja momentaneamente desatualizado).
        const { data: resultadoConvite, error: erroConvite } = await supabase.rpc("concluir_convite_equipe")
        if (erroConvite) {
          console.error("Erro ao verificar convite de equipe:", erroConvite.message)
          setEmpresaId(null)
          setEmpresa(null)
          setEmAcessoSuperAdmin(false)
          return
        }

        if (resultadoConvite?.vinculado) {
          // Quem tinha convite de equipe nunca deve seguir para o fluxo de
          // cadastro de empresa — limpa qualquer resquício antigo.
          limparCadastroPendente()

          const { data: dataConvite } = await supabase
            .from("usuarios_empresas")
            .select("empresa_id, acesso_superadmin, empresas(id, nome, status, plano, data_vencimento, categoria)")
            .eq("usuario_id", usuario.id)
            .eq("ativo", true)
            .order("acesso_superadmin", { ascending: false })
            .limit(1)
            .maybeSingle()

          const empresaConviteObj = Array.isArray(dataConvite?.empresas) ? dataConvite.empresas[0] : dataConvite?.empresas
          setEmpresaId(dataConvite?.empresa_id ?? null)
          setEmpresa(empresaConviteObj ?? null)
          setEmAcessoSuperAdmin(dataConvite?.acesso_superadmin === true)
          return
        }

        // PRIORIDADE 2 — só chega aqui se o servidor confirmou que NÃO
        // existe convite de equipe pendente para este usuário.
        const pendente = lerCadastroPendente()
        // Novo fluxo: dados persistem em Auth.user_metadata e a RPC só cria a
        // empresa depois da confirmação. O fallback mantém cadastros antigos.
        if (usuario.user_metadata?.nome_empresa || pendente) {
          const { error: rpcError } = usuario.user_metadata?.nome_empresa
            ? await supabase.rpc("concluir_cadastro_empresa")
            : await supabase.rpc("cadastrar_nova_empresa", {
                p_nome_empresa: pendente.nome_empresa,
                p_dados_responsavel: { nome: pendente.nome_responsavel ?? "", telefone: pendente.telefone ?? "" },
                p_categoria: pendente.categoria ?? "Outro",
              })

          limparCadastroPendente()

          if (rpcError) {
            console.error("Erro ao concluir cadastro pendente:", rpcError.message)
            setEmpresaId(null)
            setEmpresa(null)
            setEmAcessoSuperAdmin(false)
            return
          }

          const { data: dataNovo } = await supabase
            .from("usuarios_empresas")
            .select("empresa_id, acesso_superadmin, empresas(id, nome, status, plano, data_vencimento, categoria)")
            .eq("usuario_id", usuario.id)
            .eq("ativo", true)
            .order("acesso_superadmin", { ascending: false })
            .limit(1)
            .maybeSingle()

          const empresaNovoObj = Array.isArray(dataNovo?.empresas) ? dataNovo.empresas[0] : dataNovo?.empresas
          setEmpresaId(dataNovo?.empresa_id ?? null)
          setEmpresa(empresaNovoObj ?? null)
          setEmAcessoSuperAdmin(dataNovo?.acesso_superadmin === true)
          return
        }

        setEmpresaId(null)
        setEmpresa(null)
        setEmAcessoSuperAdmin(false)
        return
      }

      setEmpresaId(data?.empresa_id ?? null)
      setEmpresa(empresaObj ?? null)
      setEmAcessoSuperAdmin(data?.acesso_superadmin === true)
    } catch (err) {
      console.error("Erro inesperado ao carregar empresa:", err?.message ?? err)
      setEmpresaId(null)
      setEmpresa(null)
      setEmAcessoSuperAdmin(false)
    } finally {
      // Garante que o loading nunca fica preso em true (inclusive em erro)
      // e que os dados ficam marcados como calculados para este usuário.
      setDadosCarregadosPara(usuario?.id ?? null)
      setBuscando(false)
    }
  }

  useEffect(() => {
    carregarEmpresa()
  }, [usuario])

  // true enquanto não existirem dados calculados para o usuário atual.
  // Fecha a janela de race em que `usuario` já chegou do auth, mas o
  // fetch de empresa/SuperAdmin ainda não rodou nem terminou.
  const carregandoEmpresa = buscando || (!!usuario && dadosCarregadosPara !== usuario.id)

  return (
    <EmpresaContext.Provider
      value={{
        empresaId,
        empresa,
        empresaAtual: empresa,
        eSuperAdmin,
        emAcessoSuperAdmin,
        carregando: carregandoEmpresa,
        carregandoEmpresa,
        recarregarEmpresa: carregarEmpresa,
      }}
    >
      {children}
    </EmpresaContext.Provider>
  )
}

export function useEmpresa() {
  const contexto = useContext(EmpresaContext)
  if (contexto === undefined) {
    throw new Error("useEmpresa precisa ser usado dentro de um EmpresaProvider")
  }
  return contexto
}
