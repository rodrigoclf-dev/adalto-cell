// Monta um link do WhatsApp Web/app a partir de um telefone salvo em
// qualquer formato ((44) 99947-7245, 44999477245, etc). Se o número já
// vier com DDI (começar com 55 e tiver 12-13 dígitos), não duplica.
export function linkWhatsApp(telefone, mensagem = "") {
  if (!telefone) return null

  const digitos = telefone.replace(/\D/g, "")
  if (!digitos) return null

  const comDDI = digitos.startsWith("55") && digitos.length >= 12 ? digitos : `55${digitos}`
  const texto = mensagem ? `?text=${encodeURIComponent(mensagem)}` : ""

  return `https://wa.me/${comDDI}${texto}`
}
