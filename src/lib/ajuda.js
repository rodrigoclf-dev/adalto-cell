// Textos de ajuda do sistema: um guia curto por tela e a lista de
// "Primeiros passos". Linguagem simples, direto ao ponto.

export const GUIAS = [
  {
    rota: "/",
    titulo: "Início",
    resumo: "O resumo do dia: quanto vendeu hoje, a meta do mês e o que precisa da sua atenção.",
    passos: [
      "Olhe \"Vendas de hoje\" pra ver quanto entrou e o lucro do dia.",
      "Em \"Precisa de atenção\" aparecem produtos acabando, OS paradas e parcelas atrasadas. Clique pra resolver.",
      "Use os atalhos (Nova venda, Nova OS, Novo produto, Registrar despesa) pra fazer as coisas mais rápido.",
    ],
    dicas: ["A meta do mês é definida em Configurações."],
  },
  {
    rota: "/vendas",
    titulo: "Vendas",
    resumo: "Registrar vendas, ver o histórico, imprimir recibo, mandar pelo WhatsApp, devolver ou cancelar.",
    passos: [
      "Clique em \"Nova venda\".",
      "Escolha o cliente (ou \"Avulso\" se não quiser cadastrar).",
      "Adicione os produtos: bipe o código de barras no campo de cima, ou escolha na lista.",
      "Confira o preço e a quantidade. Preço em branco usa o preço de tabela.",
      "Escolha a FORMA DE PAGAMENTO (importante pro caixa fechar certo) e salve.",
      "Depois, clique na venda pra abrir: dá pra imprimir o recibo, mandar no WhatsApp, devolver itens ou cancelar.",
    ],
    dicas: [
      "A lista mostra 7 dias por vez. Pra achar venda antiga, use a busca ou \"Mostrar mais dias\".",
      "\"Venda avulsa\" é a venda rápida, sem escolher cliente.",
    ],
  },
  {
    rota: "/orcamentos",
    titulo: "Orçamentos",
    resumo: "Fazer um orçamento pro cliente sem mexer no estoque, e transformar em venda quando ele aceitar.",
    passos: [
      "Clique em \"Novo orçamento\", escolha o cliente e os produtos.",
      "Imprima ou mande no WhatsApp.",
      "Quando o cliente aceitar, clique em \"Virar venda\": aí sim baixa o estoque e entra no caixa.",
    ],
    dicas: ["Orçamento vencido fica marcado. Dá pra refazer com outra validade."],
  },
  {
    rota: "/precos",
    titulo: "Preços",
    resumo: "Listas de preço (revenda, atacado), reajuste de vários produtos de uma vez e histórico de preço.",
    passos: [
      "Listas de preço: crie uma lista (ex: Revenda -10%) e, se quiser, preço fixo pra alguns produtos.",
      "No cadastro do cliente, escolha a lista dele. Na venda pra esse cliente o preço já vem certo.",
      "Reajuste em massa: filtre os produtos, escolha quanto aumentar, veja a prévia e confirme.",
      "Histórico: mostra cada mudança de preço, quando e por quem.",
    ],
    dicas: ["Só Dono e Gerente veem essa tela."],
  },
  {
    rota: "/comissoes",
    titulo: "Comissões e metas",
    resumo: "Quanto cada vendedor ganha de comissão e a meta do mês.",
    passos: [
      "Defina a porcentagem de comissão de cada pessoa da equipe.",
      "Coloque a meta do mês e acompanhe quanto cada um já vendeu.",
    ],
    dicas: ["A comissão conta as vendas onde a pessoa foi escolhida como vendedor."],
  },
  {
    rota: "/maquininha",
    titulo: "Maquininha",
    resumo: "Os pagamentos que passaram na maquininha do Mercado Pago, pra você registrar a venda.",
    passos: [
      "Quando um pagamento cai, ele aparece aqui.",
      "Clique pra registrar a venda daquele pagamento.",
    ],
    dicas: ["A configuração da maquininha fica em Configurações › Maquininha & Pix."],
  },
  {
    rota: "/notas-promissorias",
    titulo: "Notas promissórias",
    resumo: "Vendas parceladas no fiado com nota promissória e controle das parcelas.",
    passos: [
      "Crie a nota com o cliente, o valor e as parcelas.",
      "Imprima pro cliente assinar.",
      "Quando ele pagar uma parcela, marque como paga.",
    ],
    dicas: ["Parcelas atrasadas aparecem no Início."],
  },
  {
    rota: "/produtos",
    titulo: "Produtos",
    resumo: "Cadastro de tudo que a loja vende: preço, custo, estoque, código de barras e categoria.",
    passos: [
      "Clique em \"Novo produto\" e preencha nome, categoria, custo, preço e estoque.",
      "Código de barras: bipe o código da caixa. Se deixar em branco, o sistema cria um código interno.",
      "Estoque mínimo: quando chegar nele, o produto aparece como \"acabando\".",
      "Pra editar, clique no lápis do produto.",
    ],
    dicas: [
      "Dá pra buscar pelo nome, modelo ou código de barras.",
      "\"Dados fiscais\" no cadastro só precisa quando for emitir nota.",
    ],
  },
  {
    rota: "/etiquetas",
    titulo: "Etiquetas",
    resumo: "Imprimir etiqueta de preço com código de barras pra bipar na venda.",
    passos: [
      "Bipe ou procure os produtos e escolha quantas etiquetas de cada (\"Estoque\" põe uma por unidade).",
      "Escolha o tamanho: térmica (rolo) ou folha A4.",
      "Marque o que aparece (nome da loja, modelo, preço) e veja a prévia.",
      "Clique em Imprimir. Na janela, escolha a impressora e deixe a escala em 100%.",
    ],
    dicas: ["Imprima UMA primeiro e teste no leitor antes de imprimir muitas."],
  },
  {
    rota: "/estoque",
    titulo: "Estoque",
    resumo: "Ver o estoque e lançar entradas, saídas e ajustes na mão.",
    passos: [
      "Procure o produto e clique em movimentar.",
      "Escolha entrada (chegou), saída (perdeu/quebrou) ou ajuste (corrigir o número).",
      "Escreva o motivo: fica registrado.",
    ],
    dicas: ["Venda e compra mexem no estoque sozinhas. Aqui é só pra acertos."],
  },
  {
    rota: "/compras",
    titulo: "Compras",
    resumo: "Registrar o que você comprou do fornecedor: soma no estoque e lança a despesa.",
    passos: [
      "Clique em \"Nova compra\", escolha o fornecedor e os produtos com a quantidade e o custo.",
      "Ao salvar, o estoque aumenta e a despesa entra no Financeiro.",
    ],
    dicas: ["O custo da compra atualiza o custo do produto."],
  },
  {
    rota: "/fornecedores",
    titulo: "Fornecedores",
    resumo: "Cadastro de quem vende pra loja, com contato e histórico de compras.",
    passos: [
      "Clique em \"Novo fornecedor\" e preencha nome e WhatsApp.",
      "No cadastro do produto, escolha o fornecedor preferido dele.",
    ],
    dicas: ["A Reposição usa o fornecedor preferido pra montar o pedido de compra."],
  },
  {
    rota: "/reposicao",
    titulo: "Reposição",
    resumo: "Lista do que comprar, calculada pelo que mais vende e pelo estoque mínimo.",
    passos: [
      "Confira a lista sugerida e ajuste as quantidades.",
      "Mande o pedido pro fornecedor pelo WhatsApp ou imprima.",
    ],
    dicas: ["Produto que não vendeu nada em 30 dias fica escondido (tem uma caixinha pra mostrar)."],
  },
  {
    rota: "/inventario",
    titulo: "Inventário",
    resumo: "Contar o estoque de verdade e acertar o sistema de uma vez.",
    passos: [
      "Comece um inventário (pode ser só de uma categoria).",
      "Conte as peças na prateleira e digite a quantidade de cada produto.",
      "No fim, confira as diferenças e finalize: o estoque é acertado.",
    ],
    dicas: ["Faça com a loja fechada ou parada, pra não vender no meio da contagem."],
  },
  {
    rota: "/clientes",
    titulo: "Clientes",
    resumo: "Cadastro dos clientes, histórico de compras e lista de preço de cada um.",
    passos: [
      "Clique em \"Novo cliente\" e coloque nome e WhatsApp.",
      "Clique no cliente pra ver tudo que ele comprou e as OS dele.",
    ],
    dicas: ["Dá pra criar o cliente direto na hora da venda também."],
  },
  {
    rota: "/agenda",
    titulo: "Agenda",
    resumo: "O dia a dia em calendário: vendas, consertos e despesas de cada dia.",
    passos: ["Clique num dia pra ver o que aconteceu nele."],
    dicas: [],
  },
  {
    rota: "/assistencia",
    titulo: "Assistência (ordens de serviço)",
    resumo: "Os aparelhos na bancada: do recebimento até a entrega, com peças, técnico e garantia.",
    passos: [
      "Clique em \"Nova OS\": cliente, aparelho, defeito, senha, o que deixou junto e como o aparelho chegou (checklist).",
      "Escolha o técnico e a previsão de entrega.",
      "Em \"Peças e serviços\", adicione as peças do estoque e a mão de obra. \"Usar no valor final\" põe a soma no preço.",
      "Vá mudando a etapa: Avaliação → Esperando peça → Na bancada → Pronto.",
      "Mande o link de acompanhamento no WhatsApp: o cliente vê a etapa e aprova o orçamento pelo celular.",
      "Ao marcar \"Entregue\", vira venda, as peças saem do estoque e a garantia começa a contar.",
    ],
    dicas: [
      "Se o cliente voltar com defeito na garantia, clique em \"Voltou com defeito\" no card.",
      "A senha do aparelho nunca aparece no link do cliente.",
    ],
  },
  {
    rota: "/mao-de-obra",
    titulo: "Mão de obra",
    resumo: "Tabela de serviços (troca de tela, bateria...) com preço, e os serviços feitos no mês.",
    passos: [
      "Cadastre os serviços que a loja faz com o preço.",
      "Eles aparecem pra escolher na venda e na OS.",
    ],
    dicas: [],
  },
  {
    rota: "/financeiro",
    titulo: "Financeiro",
    resumo: "Contas a pagar e a receber: o que vence, o que está atrasado e o que já foi pago.",
    passos: [
      "Clique em \"Novo lançamento\" pra uma conta (aluguel, luz, fornecedor...).",
      "Conta que repete todo mês: use \"Repetir\" e escolha quantos meses.",
      "Quando pagar, clique em pagar. Errou? Dá pra desfazer.",
      "Use os filtros (Vencidas, Vence em 7 dias...) pra não esquecer nada.",
    ],
    dicas: ["Vendas e compras entram aqui sozinhas."],
  },
  {
    rota: "/caixa",
    titulo: "Caixa",
    resumo: "Abrir e fechar o caixa do dia e conferir se o dinheiro bate.",
    passos: [
      "De manhã: \"Abrir caixa\" e digite o troco que tem na gaveta.",
      "Tirou dinheiro da gaveta? \"Sangria\". Colocou? \"Suprimento\".",
      "No fim do dia: \"Fechar caixa\", conte o dinheiro e digite. O sistema mostra se sobrou ou faltou.",
    ],
    dicas: ["Só bate certo se toda venda tiver a forma de pagamento escolhida."],
  },
  {
    rota: "/dre",
    titulo: "DRE (lucro do mês)",
    resumo: "O lucro de verdade do mês: vendas menos custo dos produtos menos despesas.",
    passos: [
      "Escolha o mês.",
      "Veja de cima pra baixo: quanto vendeu, quanto custou, as despesas e o lucro.",
      "Compare com o mês anterior.",
    ],
    dicas: ["Só o Dono vê. Retiradas (seu salário) aparecem separadas."],
  },
  {
    rota: "/dados-fiscais",
    titulo: "Dados fiscais",
    resumo: "Deixar a loja e os produtos prontos pra nota fiscal (ainda não emite nota).",
    passos: [
      "Dados da empresa: digite o CEP e clique em Buscar; complete razão social, regime e inscrição estadual.",
      "Produtos: filtre por categoria, marque todos e preencha NCM, CFOP, CSOSN e origem de uma vez.",
    ],
    dicas: ["Pergunte pro contador quais códigos usar.", "Pra emitir de verdade precisa de certificado digital e de um serviço emissor."],
  },
  {
    rota: "/relatorios",
    titulo: "Relatórios",
    resumo: "Relatórios da loja com filtro de período, pra imprimir ou abrir no Excel.",
    passos: [
      "Escolha o relatório na lista da esquerda.",
      "Escolha o período (Hoje, Este mês, Mês passado...).",
      "Clique em Imprimir ou Excel (CSV).",
    ],
    dicas: ["A aba \"Visão geral\" tem os gráficos."],
  },
  {
    rota: "/equipe",
    titulo: "Equipe",
    resumo: "Quem usa o sistema e o que cada um pode fazer.",
    passos: [
      "Convide a pessoa e escolha o cargo (Gerente, Caixa, Estoquista, Funcionário).",
      "Cada cargo vê só as telas dele.",
    ],
    dicas: ["Desative quem saiu da loja em vez de apagar."],
  },
  {
    rota: "/auditoria",
    titulo: "Auditoria",
    resumo: "Registro de quem fez o quê no sistema (criou, editou, apagou).",
    passos: ["Use os filtros pra achar uma mudança por pessoa ou por data."],
    dicas: [],
  },
]

export const PRIMEIROS_PASSOS = [
  { id: "config", titulo: "Preencher os dados da loja", texto: "Clique em \"Configurações\", lá no fim do menu: nome, logo, WhatsApp, endereço, garantia padrão e meta do mês.", rota: null },
  { id: "equipe", titulo: "Cadastrar a equipe", texto: "Cada pessoa com o seu cargo.", rota: "/equipe", acao: "Abrir Equipe" },
  { id: "produtos", titulo: "Conferir os produtos", texto: "Preço, custo, estoque e estoque mínimo dos que mais vendem.", rota: "/produtos", acao: "Abrir Produtos" },
  { id: "caixa", titulo: "Abrir o caixa", texto: "Todo dia de manhã, com o troco da gaveta. Fechar no fim do dia.", rota: "/caixa", acao: "Abrir Caixa" },
  { id: "pagamento", titulo: "Sempre escolher a forma de pagamento", texto: "Em toda venda. Sem isso o caixa e os relatórios ficam errados.", rota: "/vendas", acao: "Abrir Vendas" },
  { id: "tecnico", titulo: "Escolher o técnico nas OS", texto: "E a previsão de entrega e as peças usadas.", rota: "/assistencia", acao: "Abrir Assistência" },
  { id: "fornecedores", titulo: "Cadastrar os fornecedores", texto: "Pra Reposição montar a lista de compras.", rota: "/fornecedores", acao: "Abrir Fornecedores" },
  { id: "etiquetas", titulo: "Testar uma etiqueta", texto: "Imprimir uma e bipar no leitor.", rota: "/etiquetas", acao: "Abrir Etiquetas" },
]

/** Acha o guia da tela atual (pela rota mais parecida). */
export function guiaDaRota(caminho) {
  const exato = GUIAS.find((g) => g.rota === caminho)
  if (exato) return exato
  return GUIAS.filter((g) => g.rota !== "/" && caminho.startsWith(g.rota)).sort((a, b) => b.rota.length - a.rota.length)[0] ?? null
}

const CHAVE = "ajuda-passos-feitos"
export function lerPassosFeitos() {
  try { return new Set(JSON.parse(localStorage.getItem(CHAVE) || "[]")) } catch { return new Set() }
}
export function salvarPassosFeitos(set) {
  try { localStorage.setItem(CHAVE, JSON.stringify([...set])) } catch { /* sem armazenamento */ }
}
