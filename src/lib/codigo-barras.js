// Código de barras sem biblioteca externa.
// - codigoDoProduto: o código gravado no produto, ou o código interno (pelo id).
// - acharProdutoPorCodigo: acha o produto lendo/bipando o código.
// - svgCode128: desenha o código de barras (Code 128, lido por qualquer leitor).
// - lerCodigoPelaCamera: usa o leitor de código do navegador (Chrome do Android).

// Código interno: "2" + id com 11 dígitos (12 dígitos). Começa com 2 = uso
// interno da loja, não bate com código de fábrica.
export function codigoInterno(id) {
  return "2" + String(id).padStart(11, "0")
}

export function codigoDoProduto(produto) {
  const proprio = String(produto?.codigoBarras ?? "").trim()
  return proprio || codigoInterno(produto.id)
}

export function limparCodigo(texto) {
  return String(texto ?? "").trim().replace(/\s+/g, "")
}

/** Procura o produto pelo código lido (próprio ou interno). */
export function acharProdutoPorCodigo(produtos, lido) {
  const codigo = limparCodigo(lido)
  if (!codigo) return null
  const proprio = produtos.find((p) => limparCodigo(p.codigoBarras) === codigo)
  if (proprio) return proprio
  if (/^2\d{11}$/.test(codigo)) {
    const id = Number(codigo.slice(1))
    return produtos.find((p) => Number(p.id) === id && !limparCodigo(p.codigoBarras)) ?? null
  }
  return null
}

// ---------------- Code 128 ----------------
// Padrões das 107 barras (larguras alternando barra/espaço).
const PADROES = [
  "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
  "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
  "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
  "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
  "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
  "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
  "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
  "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
  "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
  "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
  "114131","311141","411131","211412","211214","211232","2331112",
]
const INICIO_B = 104
const INICIO_C = 105
const TROCA_B = 100
const FIM = 106

function simbolos(texto) {
  const s = String(texto)
  const soDigitosPar = /^\d+$/.test(s) && s.length % 2 === 0 && s.length >= 4
  const codigos = []
  if (soDigitosPar) {
    codigos.push(INICIO_C)
    for (let i = 0; i < s.length; i += 2) codigos.push(Number(s.slice(i, i + 2)))
  } else if (/^\d+$/.test(s) && s.length >= 5) {
    // Ímpar: pares em C e o último dígito em B
    codigos.push(INICIO_C)
    for (let i = 0; i < s.length - 1; i += 2) codigos.push(Number(s.slice(i, i + 2)))
    codigos.push(TROCA_B, s.charCodeAt(s.length - 1) - 32)
  } else {
    codigos.push(INICIO_B)
    for (const ch of s) {
      const c = ch.charCodeAt(0)
      codigos.push(c >= 32 && c <= 126 ? c - 32 : 0)
    }
  }
  let soma = codigos[0]
  for (let i = 1; i < codigos.length; i++) soma += codigos[i] * i
  codigos.push(soma % 103, FIM)
  return codigos
}

/**
 * Devolve o SVG (texto) do código de barras.
 * modulo = largura da barra mais fina (unidades do SVG), altura = altura das barras.
 */
export function svgCode128(texto, { altura = 40, modulo = 1, margem = 8 } = {}) {
  const lista = simbolos(texto)
  let x = margem
  const barras = []
  for (const cod of lista) {
    const padrao = PADROES[cod]
    for (let i = 0; i < padrao.length; i++) {
      const w = Number(padrao[i]) * modulo
      if (i % 2 === 0) barras.push(`<rect x="${x}" y="0" width="${w}" height="${altura}"/>`)
      x += w
    }
  }
  const largura = x + margem
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${altura}" preserveAspectRatio="none" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${barras.join("")}</g></svg>`
}

// ---------------- câmera ----------------
export function cameraDisponivel() {
  return typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia
}

/**
 * Abre a câmera traseira dentro do <video> e devolve uma função pra parar.
 * onLido(codigo) é chamado na primeira leitura.
 */
export async function lerCodigoPelaCamera(video, onLido, onErro) {
  let parado = false
  let stream = null
  try {
    // eslint-disable-next-line no-undef
    const detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "qr_code"] })
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false })
    video.srcObject = stream
    await video.play()
    const passo = async () => {
      if (parado) return
      try {
        const achados = await detector.detect(video)
        if (achados.length && achados[0].rawValue) {
          parar()
          onLido(achados[0].rawValue)
          return
        }
      } catch {
        // quadro ruim, tenta o próximo
      }
      setTimeout(passo, 180)
    }
    passo()
  } catch (e) {
    parar()
    onErro?.(e?.name === "NotAllowedError" ? "Você não deixou o site usar a câmera." : "Não deu pra abrir a câmera neste aparelho.")
  }
  function parar() {
    parado = true
    stream?.getTracks().forEach((t) => t.stop())
    if (video) video.srcObject = null
  }
  return parar
}
