// Informações do sistema mostradas na aba "Sobre".
// Toda vez que você (ou o Claude) fizer uma atualização importante,
// basta adicionar uma nova entrada no topo do CHANGELOG.

export const VERSAO_ATUAL = "1.5.0"

export const CHANGELOG = [
  {
    versao: "1.5.0",
    data: "2026-08-12",
    itens: [
      "Configurações reformulada: preview ao vivo do recibo, abas redesenhadas e nova organização (Loja, Contato & Redes, Vendas & Recibo, Maquininha & Pix, Notificações).",
      "Novos campos: slogan, CNPJ/CPF, e-mail comercial, Facebook, TikTok e mensagem personalizada do recibo (usa no impresso e no WhatsApp).",
      "Forma de pagamento padrão da loja — a tela de venda já abre com ela selecionada e a venda é salva com a forma usada.",
      "Aba Maquininha & Pix com o endereço do webhook pronto pra copiar e taxa média de cartão (descontada do lucro nos relatórios).",
    ],
  },
  {
    versao: "1.4.0",
    data: "2026-07-30",
    itens: [
      "Novo botão \"Gasto rápido\" no rodapé (atalho: tecla G), pra registrar em segundos uma saída/despesa ou uma compra de reposição de estoque, de qualquer tela do sistema.",
      "Objetivo: evitar esquecimento de compras e despesas do dia a dia, que antes bagunçavam o cálculo de lucro.",
    ],
  },
  {
    versao: "1.3.0",
    data: "2026-07-30",
    itens: [
      "Novo centro de notificações (sino no cabeçalho) com avisos coloridos: notas promissórias vencidas/a vencer, estoque baixo/esgotado e meta do mês batida.",
      "Contador de alertas pendentes no sino e atualização automática a cada 5 minutos.",
    ],
  },
  {
    versao: "1.2.0",
    data: "2026-07-30",
    itens: [
      "Novo painel de metas do mês no Dashboard: barra de progresso com % da meta batida.",
      "Meta de vendas mensal configurável em Configurações > Geral.",
    ],
  },
  {
    versao: "1.1.0",
    data: "2026-07-28",
    itens: [
      "Nova aba de Configurações da loja: logo, WhatsApp, Instagram, endereço, horário e garantia padrão.",
      "Aba \"Sobre\" reformulada com changelog, créditos e botão de feedback.",
    ],
  },
  {
    versao: "1.0.0",
    data: "2026-01-01",
    itens: [
      "Lançamento do sistema: Dashboard, Produtos, Clientes, Vendas, Compras, Agenda, Assistência e Relatórios.",
      "Emissão de Pix Copia e Cola, recibos e notas promissórias.",
    ],
  },
]

export const CREDITOS = {
  desenvolvido_para: "Adalto Cell",
  descricao: "Sistema de gestão feito sob medida para a loja: controle de estoque, vendas, clientes, ordens de serviço e financeiro em um só lugar.",
}

// Para onde vai o botão "Enviar feedback" — troque pelo seu WhatsApp/e-mail.
export const FEEDBACK_WHATSAPP = "" // ex: "5511999999999" (só números, com DDI+DDD)
export const FEEDBACK_EMAIL = "" // ex: "seuemail@gmail.com"
