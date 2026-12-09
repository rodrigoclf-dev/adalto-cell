// ============================================================
// REGRA CENTRAL DE PERMISSÕES POR CARGO
// ============================================================
//
// Matriz FIXA por papel (não customizável por empresa — decisão
// consciente para manter simples agora; personalização por empresa
// fica para uma etapa futura, quando o sistema estiver mais maduro).
//
// Isto é só a camada de UX (esconder botão/rota/menu). A proteção
// que realmente importa é no banco (RLS), que aplica as mesmas
// regras de forma independente — ver migrations de permissões.
//
// Nunca confie só neste arquivo para decidir se uma operação
// é permitida.
// ============================================================

export const PAPEIS = [
  "Dono",
  "Gerente",
  "Caixa",
  "Estoquista",
  "Funcionário",
]

export const MODULOS = {
  DASHBOARD: "dashboard",
  PRODUTOS: "produtos",
  ESTOQUE: "estoque",
  CATEGORIAS: "categorias",
  CLIENTES: "clientes",
  VENDAS: "vendas",
  COMPRAS: "compras",
  DESPESAS: "despesas",
  FINANCEIRO: "financeiro",
  ASSISTENCIA: "assistencia",
  AGENDA: "agenda",
  MAO_DE_OBRA: "maoDeObra",
  NOTAS_PROMISSORIAS: "notasPromissorias",
  MAQUININHA: "maquininha",
  RELATORIOS: "relatorios",
  AUDITORIA: "auditoria",
  EQUIPE: "equipe",
  CONFIGURACOES: "configuracoes",
}

// V = ver
// C = criar
// E = editar
// X = excluir
function acoes(v, c, e, x) {
  return {
    ver: v,
    criar: c,
    editar: e,
    excluir: x,
  }
}

const TUDO = acoes(true, true, true, true)
const NADA = acoes(false, false, false, false)
const SO_VER = acoes(true, false, false, false)

const MATRIZ_PADRAO = {
  // ==========================================================
  // DONO
  // ==========================================================
  Dono: {
    [MODULOS.DASHBOARD]: SO_VER,
    [MODULOS.PRODUTOS]: TUDO,
    [MODULOS.ESTOQUE]: TUDO,
    [MODULOS.CATEGORIAS]: TUDO,
    [MODULOS.CLIENTES]: TUDO,
    [MODULOS.VENDAS]: TUDO,
    [MODULOS.COMPRAS]: TUDO,
    [MODULOS.DESPESAS]: TUDO,
    [MODULOS.FINANCEIRO]: TUDO,
    [MODULOS.ASSISTENCIA]: TUDO,
    [MODULOS.AGENDA]: TUDO,
    [MODULOS.MAO_DE_OBRA]: TUDO,
    [MODULOS.NOTAS_PROMISSORIAS]: TUDO,
    [MODULOS.MAQUININHA]: TUDO,
    [MODULOS.RELATORIOS]: SO_VER,
    [MODULOS.AUDITORIA]: SO_VER,
    [MODULOS.EQUIPE]: TUDO,
    [MODULOS.CONFIGURACOES]: TUDO,
  },

  // ==========================================================
  // GERENTE
  // ==========================================================
  Gerente: {
    [MODULOS.DASHBOARD]: SO_VER,

    [MODULOS.PRODUTOS]: TUDO,

    // Mesma matriz de acesso a estoque das RPCs no banco
    // (estoque_entrada/estoque_saida/estoque_ajuste só aceitam
    // Dono, Gerente ou Estoquista).
    [MODULOS.ESTOQUE]: TUDO,

    [MODULOS.CATEGORIAS]: acoes(
      true,
      true,
      true,
      false
    ),

    [MODULOS.CLIENTES]: TUDO,

    [MODULOS.VENDAS]: TUDO,

    [MODULOS.COMPRAS]: acoes(
      true,
      true,
      true,
      false
    ),

    [MODULOS.DESPESAS]: acoes(
      true,
      true,
      true,
      false
    ),

    [MODULOS.FINANCEIRO]: acoes(
      true,
      true,
      true,
      false
    ),

    [MODULOS.ASSISTENCIA]: TUDO,

    [MODULOS.AGENDA]: acoes(
      true,
      true,
      true,
      false
    ),

    [MODULOS.MAO_DE_OBRA]: acoes(
      true,
      true,
      true,
      false
    ),

    [MODULOS.NOTAS_PROMISSORIAS]: acoes(
      true,
      true,
      true,
      false
    ),

    [MODULOS.MAQUININHA]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.RELATORIOS]: SO_VER,

    [MODULOS.AUDITORIA]: SO_VER,

    // Gerente não gerencia Dono/Gerente.
    // Essa regra também é reforçada no banco.
    [MODULOS.EQUIPE]: acoes(
      true,
      true,
      true,
      false
    ),

    [MODULOS.CONFIGURACOES]: SO_VER,
  },

  // ==========================================================
  // CAIXA
  // ==========================================================
  Caixa: {
    [MODULOS.DASHBOARD]: SO_VER,

    [MODULOS.PRODUTOS]: SO_VER,

    // Caixa não mexe em estoque (bate com a RLS: só Dono/Gerente/
    // Estoquista podem ver ou gravar estoque_movimentacoes).
    [MODULOS.ESTOQUE]: NADA,

    [MODULOS.CATEGORIAS]: NADA,

    [MODULOS.CLIENTES]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.VENDAS]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.COMPRAS]: NADA,

    // Quem fecha o caixa também pode lançar gasto rápido.
    [MODULOS.DESPESAS]: acoes(
      true,
      true,
      false,
      false
    ),

    // Caixa só visualiza o financeiro (sem editar/lançar contas), dado que
    // não tem visão de custo/margem.
    [MODULOS.FINANCEIRO]: SO_VER,

    [MODULOS.ASSISTENCIA]: SO_VER,

    [MODULOS.AGENDA]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.MAO_DE_OBRA]: NADA,

    [MODULOS.NOTAS_PROMISSORIAS]: SO_VER,

    [MODULOS.MAQUININHA]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.RELATORIOS]: SO_VER,

    [MODULOS.AUDITORIA]: NADA,

    [MODULOS.EQUIPE]: NADA,

    [MODULOS.CONFIGURACOES]: NADA,
  },

  // ==========================================================
  // ESTOQUISTA
  // ==========================================================
  Estoquista: {
    [MODULOS.DASHBOARD]: SO_VER,

    [MODULOS.PRODUTOS]: acoes(
      true,
      true,
      true,
      false
    ),

    // Ver + registrar movimentações (entrada/saída/ajuste).
    // Sem "editar"/"excluir" porque movimentações são imutáveis.
    [MODULOS.ESTOQUE]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.CATEGORIAS]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.CLIENTES]: SO_VER,

    [MODULOS.VENDAS]: NADA,

    [MODULOS.COMPRAS]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.DESPESAS]: NADA,

    [MODULOS.FINANCEIRO]: NADA,

    [MODULOS.ASSISTENCIA]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.AGENDA]: NADA,

    [MODULOS.MAO_DE_OBRA]: NADA,

    [MODULOS.NOTAS_PROMISSORIAS]: NADA,

    [MODULOS.MAQUININHA]: NADA,

    [MODULOS.RELATORIOS]: SO_VER,

    [MODULOS.AUDITORIA]: NADA,

    [MODULOS.EQUIPE]: NADA,

    [MODULOS.CONFIGURACOES]: NADA,
  },

  // ==========================================================
  // FUNCIONÁRIO
  // ==========================================================
  //
  // Funcionário pode:
  // - visualizar produtos e preços de venda
  // - cadastrar clientes
  // - criar vendas
  // - adicionar itens às vendas
  // - registrar pagamentos
  // - criar compras
  // - trabalhar com assistência
  //
  // Funcionário NÃO pode:
  // - editar/excluir vendas
  // - editar/excluir compras
  // - criar/editar/excluir produtos
  // - acessar relatórios
  // - acessar auditoria/equipe/configurações
  //
  // Custo/lucro continua sendo uma operação sensível,
  // liberada somente para Dono através de podeVerCustoLucro().
  // ==========================================================
  "Funcionário": {
    [MODULOS.DASHBOARD]: SO_VER,

    [MODULOS.PRODUTOS]: SO_VER,

    // Funcionário não mexe em estoque (mesma regra da RLS).
    [MODULOS.ESTOQUE]: NADA,

    [MODULOS.CATEGORIAS]: NADA,

    [MODULOS.CLIENTES]: acoes(
      true,
      true,
      false,
      false
    ),

    // VER + CRIAR
    // NÃO EDITA + NÃO EXCLUI
    [MODULOS.VENDAS]: acoes(
      true,
      true,
      false,
      false
    ),

    // VER + CRIAR
    // NÃO EDITA + NÃO EXCLUI
    [MODULOS.COMPRAS]: acoes(
      true,
      true,
      false,
      false
    ),

    [MODULOS.DESPESAS]: NADA,

    [MODULOS.FINANCEIRO]: NADA,

    [MODULOS.ASSISTENCIA]: acoes(
      true,
      true,
      true,
      false
    ),

    [MODULOS.AGENDA]: NADA,

    [MODULOS.MAO_DE_OBRA]: SO_VER,

    [MODULOS.NOTAS_PROMISSORIAS]: NADA,

    [MODULOS.MAQUININHA]: NADA,

    [MODULOS.RELATORIOS]: NADA,

    [MODULOS.AUDITORIA]: NADA,

    [MODULOS.EQUIPE]: NADA,

    [MODULOS.CONFIGURACOES]: NADA,
  },
}

// ============================================================
// VERIFICAÇÃO DE PERMISSÃO
// ============================================================
//
// Papel desconhecido ou ainda não carregado = negar.
// Isso mantém o comportamento fail-closed.
// ============================================================

export function temPermissao(
  papel,
  modulo,
  acao = "ver"
) {
  const regrasDoPapel = MATRIZ_PADRAO[papel]

  if (!regrasDoPapel) {
    return false
  }

  const regrasDoModulo = regrasDoPapel[modulo]

  if (!regrasDoModulo) {
    return false
  }

  return !!regrasDoModulo[acao]
}

// ============================================================
// CUSTO / MARGEM / LUCRO
// ============================================================
//
// Por enquanto somente o Dono pode visualizar informações
// sensíveis de custo, margem e lucro.
//
// IMPORTANTE:
// Esta função é uma regra de UX.
// Se quisermos impedir acesso real aos dados no futuro,
// precisaremos proteger esses campos também no banco,
// porque RLS é proteção de linhas, não de colunas.
// ============================================================

export function podeVerCustoLucro(papel) {
  return papel === "Dono"
}