// src/lib/notaPromissoria.js
//
// Converte valor em reais para extenso e gera o HTML de impressão
// de uma nota promissória, no mesmo estilo do imprimirRecibo que você já usa.

const UNIDADES = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"]
const DEZ_A_DEZENOVE = [
  "dez", "onze", "doze", "treze", "quatorze", "quinze",
  "dezesseis", "dezessete", "dezoito", "dezenove",
]
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"]
const CENTENAS = [
  "", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos",
  "seiscentos", "setecentos", "oitocentos", "novecentos",
]

function blocoAte999(n) {
  if (n === 0) return ""
  if (n === 100) return "cem"

  const c = Math.floor(n / 100)
  const resto = n % 100
  const partes = []

  if (c > 0) partes.push(CENTENAS[c])

  if (resto > 0) {
    if (resto < 10) partes.push(UNIDADES[resto])
    else if (resto < 20) partes.push(DEZ_A_DEZENOVE[resto - 10])
    else {
      const d = Math.floor(resto / 10)
      const u = resto % 10
      partes.push(u > 0 ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d])
    }
  }

  return partes.join(" e ")
}

function inteiroPorExtenso(n) {
  if (n === 0) return "zero"

  const milhoes = Math.floor(n / 1_000_000)
  const milhares = Math.floor((n % 1_000_000) / 1000)
  const resto = n % 1000

  const partes = []
  if (milhoes > 0) {
    partes.push(milhoes === 1 ? "um milhão" : `${blocoAte999(milhoes)} milhões`)
  }
  if (milhares > 0) {
    partes.push(milhares === 1 ? "mil" : `${blocoAte999(milhares)} mil`)
  }
  if (resto > 0) {
    partes.push(blocoAte999(resto))
  }

  return partes.join(" e ")
}

// 1234.56 -> "mil duzentos e trinta e quatro reais e cinquenta e seis centavos"
export function valorPorExtenso(valor) {
  const reais = Math.floor(valor)
  const centavos = Math.round((valor - reais) * 100)

  const parteReais = `${inteiroPorExtenso(reais)} ${reais === 1 ? "real" : "reais"}`
  if (centavos === 0) return parteReais

  const parteCentavos = `${inteiroPorExtenso(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`
  return `${parteReais} e ${parteCentavos}`
}

function formatarDataExtenso(iso) {
  const d = new Date(iso + "T00:00:00")
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })
}

function formatarDataCurta(iso) {
  const d = new Date(iso + "T00:00:00")
  return d.toLocaleDateString("pt-BR")
}

// nota = { valor, dataVencimento, dataEmissao, nomeDevedor, cpfDevedor, numeroParcela, totalParcelas, observacoes, nomeLoja, cidade }
export function imprimirNotaPromissoria(nota) {
  const janela = window.open("", "_blank", "width=850,height=700")
  if (!janela) {
    alert("Não foi possível abrir a janela de impressão. Verifique o bloqueador de pop-up.")
    return
  }

  const parcelaTexto =
    nota.totalParcelas > 1 ? `Parcela ${nota.numeroParcela}/${nota.totalParcelas}` : "Parcela única"

  const html = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8" />
      <title>Nota Promissória</title>
      <style>
        * { box-sizing: border-box; }
        body {
          font-family: Georgia, 'Times New Roman', serif;
          padding: 40px;
          color: #1a1a1a;
        }
        .nota {
          border: 2px solid #1a1a1a;
          border-radius: 6px;
          padding: 32px;
          max-width: 720px;
          margin: 0 auto;
        }
        .topo {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 1px solid #999;
          padding-bottom: 16px;
          margin-bottom: 20px;
        }
        .titulo { font-size: 22px; font-weight: bold; letter-spacing: 1px; }
        .subtitulo { font-size: 12px; color: #555; margin-top: 4px; }
        .valor-caixa {
          border: 2px solid #1a1a1a;
          border-radius: 6px;
          padding: 10px 16px;
          font-size: 20px;
          font-weight: bold;
          white-space: nowrap;
        }
        .linha { margin: 14px 0; line-height: 1.7; font-size: 15px; text-align: justify; }
        .campo-preenchido { border-bottom: 1px solid #444; padding: 0 4px; font-weight: 600; }
        .rodape {
          margin-top: 48px;
          display: flex;
          justify-content: space-between;
          font-size: 13px;
        }
        .assinatura {
          margin-top: 56px;
          border-top: 1px solid #1a1a1a;
          padding-top: 6px;
          width: 320px;
          text-align: center;
        }
        .obs { margin-top: 24px; font-size: 12px; color: #555; }
        @media print {
          body { padding: 0; }
          .nota { border: none; }
        }
      </style>
    </head>
    <body>
      <div class="nota">
        <div class="topo">
          <div>
            <div class="titulo">NOTA PROMISSÓRIA</div>
            <div class="subtitulo">${parcelaTexto}${nota.nomeLoja ? " · " + nota.nomeLoja : ""}</div>
          </div>
          <div class="valor-caixa">R$ ${nota.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</div>
        </div>

        <div class="linha">
          No dia <span class="campo-preenchido">${formatarDataCurta(nota.dataVencimento)}</span>
          pagarei por esta única via de NOTA PROMISSÓRIA a
          <span class="campo-preenchido">${nota.nomeLoja || "___________________"}</span>,
          ou à sua ordem, a quantia de
          <span class="campo-preenchido">${valorPorExtenso(nota.valor)}</span>,
          em moeda corrente deste país.
        </div>

        <div class="linha">
          Pagável em ${nota.cidade || "_______________"}.
        </div>

        <div class="linha">
          Emitente:
          <span class="campo-preenchido">${nota.nomeDevedor}</span>
          ${nota.cpfDevedor ? `— CPF/CNPJ: <span class="campo-preenchido">${nota.cpfDevedor}</span>` : ""}
        </div>

        ${nota.itensComprados ? `<div class="linha">Referente a: <span class="campo-preenchido">${nota.itensComprados}</span></div>` : ""}
        ${nota.formaPagamento ? `<div class="linha">Forma de pagamento combinada: <span class="campo-preenchido">${nota.formaPagamento}</span></div>` : ""}

        ${nota.observacoes ? `<div class="obs">Observações: ${nota.observacoes}</div>` : ""}

        <div class="rodape">
          <div>${nota.cidade || "___________"}, ${formatarDataExtenso(nota.dataEmissao)}.</div>
        </div>

        <div class="assinatura">Assinatura do emitente</div>
      </div>
      <script>
        window.onload = () => { window.print(); };
      </script>
    </body>
    </html>
  `

  janela.document.write(html)
  janela.document.close()
}