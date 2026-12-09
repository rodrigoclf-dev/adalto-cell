// Gera o HTML do recibo (comprovante de venda, não é nota fiscal) e abre
// a janela de impressão do navegador. Layout tipo A4/documento, com
// cabeçalho, dados da loja e tabela de itens bem estruturada.

function gerarReciboHtml({
  numero,
  clienteNome,
  clienteTelefone,
  itens,
  total,
  data,
  nomeLoja,
  slogan,
  cidade,
  cnpj,
  logoUrl,
  endereco,
  whatsapp,
  chavePix,
  mensagemRecibo,
}) {
  const dataFormatada = new Date(data).toLocaleDateString("pt-BR")
  const horaFormatada = new Date(data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  const numeroFormatado = numero ? `#${String(numero).padStart(6, "0")}` : ""

  const linhasItens = itens
    .map((item, i) => {
      const subtotal = item.preco * item.quantidade
      return `
        <tr class="${i % 2 === 1 ? "linha-alt" : ""}">
          <td class="col-item">
            <span class="nome-item">${item.nome}</span>
          </td>
          <td class="col-qtd">${item.quantidade}</td>
          <td class="col-preco">R$ ${item.preco.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
          <td class="col-subtotal">R$ ${subtotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
        </tr>`
    })
    .join("")

  const qtdItens = itens.reduce((acc, item) => acc + item.quantidade, 0)

  const whatsappFormatado = whatsapp
    ? whatsapp.replace(/^55/, "").replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3")
    : null

  return `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Comprovante de Venda ${numeroFormatado}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body {
    font-family: 'Inter', 'Segoe UI', Arial, sans-serif;
    color: #1a1a2e;
    max-width: 720px;
    margin: 0 auto;
    padding: 0;
  }

  /* Cabeçalho */
  .cabecalho {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 18px;
    border-bottom: 3px solid #6d4fe0;
  }
  .marca { display: flex; align-items: center; gap: 14px; }
  .logo {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    object-fit: cover;
    background: #6d4fe0;
  }
  .logo-placeholder {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    background: linear-gradient(135deg, #6d4fe0, #8b5cf6);
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    font-size: 22px;
    font-weight: 700;
  }
  .nome-loja { font-size: 22px; font-weight: 700; letter-spacing: -0.3px; margin: 0; }
  .subtitulo-loja { font-size: 12px; color: #6b7280; margin: 2px 0 0; }
  .cabecalho-direita { text-align: right; }
  .tipo-doc {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1.5px;
    color: #6d4fe0;
    text-transform: uppercase;
    margin: 0 0 4px;
  }
  .numero-doc { font-size: 18px; font-weight: 700; margin: 0; font-variant-numeric: tabular-nums; }
  .data-doc { font-size: 12px; color: #6b7280; margin: 2px 0 0; }

  /* Dados da loja e cliente */
  .info-grid {
    display: flex;
    justify-content: space-between;
    gap: 24px;
    margin-top: 22px;
    padding-bottom: 18px;
  }
  .info-bloco { flex: 1; }
  .info-label {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 1px;
    text-transform: uppercase;
    color: #9ca3af;
    margin: 0 0 6px;
  }
  .info-linha { font-size: 13px; margin: 0 0 2px; color: #374151; }
  .info-linha strong { color: #1a1a2e; }

  /* Tabela de itens */
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  thead th {
    text-align: left;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    color: #fff;
    background: #1a1a2e;
    padding: 10px 12px;
  }
  thead th.col-qtd, thead th.col-preco, thead th.col-subtotal { text-align: right; }
  tbody td { padding: 10px 12px; font-size: 13px; border-bottom: 1px solid #e5e7eb; }
  tbody tr.linha-alt { background: #f9fafb; }
  .col-qtd, .col-preco, .col-subtotal { text-align: right; font-variant-numeric: tabular-nums; }
  .nome-item { font-weight: 500; }

  /* Totais */
  .totais {
    margin-top: 16px;
    margin-left: auto;
    width: 260px;
  }
  .linha-total {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    padding: 5px 0;
    color: #6b7280;
  }
  .linha-total-final {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 8px;
    padding: 12px 16px;
    background: #1a1a2e;
    border-radius: 10px;
  }
  .linha-total-final .rotulo { font-size: 12px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; color: #c4b5fd; }
  .linha-total-final .valor { font-size: 20px; font-weight: 700; color: #fff; font-variant-numeric: tabular-nums; }

  /* Rodapé */
  .rodape {
    margin-top: 36px;
    padding-top: 16px;
    border-top: 1px solid #e5e7eb;
    text-align: center;
  }
  .agradecimento { font-size: 14px; font-weight: 600; color: #1a1a2e; margin: 0 0 6px; }
  .contato { font-size: 11px; color: #9ca3af; margin: 2px 0; }
  .aviso {
    margin-top: 18px;
    font-size: 10px;
    color: #b0b3bd;
    text-align: center;
  }

  @media print {
    body { padding: 0; }
  }
</style>
</head>
<body>
  <div class="cabecalho">
    <div class="marca">
      ${logoUrl
        ? `<img class="logo" src="${logoUrl}" alt="${nomeLoja}" />`
        : `<div class="logo-placeholder">${(nomeLoja || "L").charAt(0).toUpperCase()}</div>`
      }
      <div>
        <p class="nome-loja">${nomeLoja}</p>
        <p class="subtitulo-loja">${slogan || cidade || ""}</p>
      </div>
    </div>
    <div class="cabecalho-direita">
      <p class="tipo-doc">Comprovante de venda</p>
      <p class="numero-doc">${numeroFormatado}</p>
      <p class="data-doc">${dataFormatada} às ${horaFormatada}</p>
    </div>
  </div>

  <div class="info-grid">
    <div class="info-bloco">
      <p class="info-label">Cliente</p>
      <p class="info-linha"><strong>${clienteNome}</strong></p>
      ${clienteTelefone ? `<p class="info-linha">${clienteTelefone}</p>` : ""}
    </div>
    <div class="info-bloco" style="text-align:right">
      <p class="info-label">Loja</p>
      ${cnpj ? `<p class="info-linha">CNPJ: ${cnpj}</p>` : ""}
      ${endereco ? `<p class="info-linha">${endereco}</p>` : ""}
      ${whatsappFormatado ? `<p class="info-linha">${whatsappFormatado}</p>` : ""}
      ${chavePix ? `<p class="info-linha">Pix/CNPJ: ${chavePix}</p>` : ""}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="col-item">Produto</th>
        <th class="col-qtd">Qtd.</th>
        <th class="col-preco">Preço un.</th>
        <th class="col-subtotal">Subtotal</th>
      </tr>
    </thead>
    <tbody>${linhasItens}</tbody>
  </table>

  <div class="totais">
    <div class="linha-total">
      <span>${qtdItens} ite${qtdItens === 1 ? "m" : "ns"}</span>
      <span>R$ ${total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="linha-total-final">
      <span class="rotulo">Total</span>
      <span class="valor">R$ ${total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
    </div>
  </div>

  <div class="rodape">
    <p class="agradecimento">${mensagemRecibo || "Obrigado pela preferência! 💜"}</p>
    ${whatsappFormatado ? `<p class="contato">${whatsappFormatado}${endereco ? " · " + endereco : ""}</p>` : ""}
    <p class="aviso">Este documento é um comprovante de venda e não possui valor fiscal.</p>
  </div>
</body>
</html>`
}

// Monta uma versão em texto simples do recibo, pra mandar por WhatsApp
// (não dá pra enviar o recibo impresso em si, só texto/pré-preenchido).
export function textoRecibo({ clienteNome, itens, total, data, nomeLoja = "ADALTO CELL", cidade = "Luiziana - PR", mensagemRecibo }) {
  const dataFormatada = new Date(data).toLocaleString("pt-BR")

  const linhasItens = (itens ?? [])
    .map((item) => `${item.quantidade}x ${item.nome} - R$ ${(item.preco * item.quantidade).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`)
    .join("\n")

  return (
    `*${nomeLoja}*\n${cidade}\n\n` +
    `Cliente: ${clienteNome}\n` +
    `Data: ${dataFormatada}\n\n` +
    `${linhasItens}\n\n` +
    `*TOTAL: R$ ${total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}*\n\n` +
    `${mensagemRecibo || "Obrigado pela preferência!"}`
  )
}

export function imprimirRecibo({
  id,
  clienteNome,
  clienteTelefone,
  itens,
  total,
  data,
  nomeLoja = "ADALTO CELL",
  slogan,
  cidade = "Luiziana - PR",
  cnpj,
  logoUrl,
  endereco,
  whatsapp,
  chavePix,
  mensagemRecibo,
}) {
  const html = gerarReciboHtml({
    numero: id,
    clienteNome,
    clienteTelefone,
    itens,
    total,
    data,
    nomeLoja,
    slogan,
    cidade,
    cnpj,
    logoUrl,
    endereco,
    whatsapp,
    chavePix,
    mensagemRecibo,
  })
  const janela = window.open("", "_blank", "width=820,height=900")

  if (!janela) {
    alert("Não foi possível abrir a janela de impressão. Verifique se o navegador está bloqueando pop-ups.")
    return
  }

  janela.document.write(html)
  janela.document.close()
  janela.focus()

  // pequena espera pra garantir que o conteúdo carregou antes de chamar o print
  setTimeout(() => {
    janela.print()
  }, 300)
}
