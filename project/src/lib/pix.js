// Gera o código Pix "Copia e Cola" (padrão BR Code do Banco Central).
// A chave, nome e cidade agora vêm da página Configurações (banco de dados),
// não são mais fixos aqui no código.

function removerAcentos(texto) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

function campo(id, valor) {
  const tamanho = String(valor.length).padStart(2, "0")
  return `${id}${tamanho}${valor}`
}

function crc16(payload) {
  let crc = 0xffff
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? (crc << 1) ^ 0x1021 : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0")
}

// txid: identificador curto da cobrança (sem espaços/acentos, até 25 caracteres).
export function gerarPayloadPix({ chave, nome, cidade, valor, txid = "***" }) {
  const nomeFormatado = removerAcentos(nome).toUpperCase().slice(0, 25)
  const cidadeFormatada = removerAcentos(cidade).toUpperCase().slice(0, 15)
  const valorFormatado = Number(valor).toFixed(2)

  const merchantAccountInfo = campo(
    "26",
    campo("00", "BR.GOV.BCB.PIX") + campo("01", chave)
  )

  const additionalData = campo("62", campo("05", txid))

  const semCrc =
    campo("00", "01") +
    campo("01", "12") +
    merchantAccountInfo +
    campo("52", "0000") +
    campo("53", "986") +
    campo("54", valorFormatado) +
    campo("58", "BR") +
    campo("59", nomeFormatado) +
    campo("60", cidadeFormatada) +
    additionalData +
    "6304"

  return semCrc + crc16(semCrc)
}