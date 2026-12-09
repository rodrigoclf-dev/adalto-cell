import { useMemo, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Check, Copy, Printer, Wallet, MessageCircle } from "lucide-react"
import { gerarPayloadPix } from "@/lib/pix"
import { imprimirRecibo } from "@/lib/recibo"
import { linkWhatsApp } from "@/lib/whatsapp"

// QR Code Pix estático, gerado com a chave cadastrada em Configurações
// (banco da loja — atualmente Sicredi, CNPJ 28.487.933.0001-74).
export function PixCobrancaDialog({ venda, config, clientes, onOpenChange }) {
  const [copiado, setCopiado] = useState(false)

  const payload = useMemo(() => {
    if (!venda || !config) return ""
    return gerarPayloadPix({
      chave: config.chavePix,
      nome: config.nomeLoja,
      cidade: config.cidade,
      valor: venda.total,
      txid: `VENDA${venda.id}`.slice(0, 25),
    })
  }, [venda, config])

  const telefoneCliente = venda?.telefone ?? clientes?.find((c) => c.id === venda?.clienteId)?.telefone

  const linkZap = telefoneCliente
    ? linkWhatsApp(
        telefoneCliente,
        `Olá! Segue a cobrança via Pix${config?.nomeLoja ? ` da ${config.nomeLoja}` : ""}:\n\n` +
          `Valor: R$ ${venda?.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}\n\n` +
          `Código Pix copia e cola:\n${payload}`
      )
    : null

  function copiarCodigo() {
    navigator.clipboard.writeText(payload)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  return (
    <Dialog open={!!venda} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-violet-400" />
            Cobrar via Pix
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 py-2">
          <div>
            <p className="text-center text-sm text-muted-foreground">Valor a pagar</p>
            <p className="text-center text-3xl font-bold dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent">
              R$ {venda?.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
          </div>

          <div className="rounded-xl bg-white p-4">
            {payload && <QRCodeSVG value={payload} size={220} />}
          </div>

          <p className="text-xs text-muted-foreground text-center">
            Peça pro cliente escanear com o app do banco dele, ou usar o código abaixo.
          </p>

          <Button
            type="button"
            variant="outline"
            className="w-full gap-2"
            onClick={copiarCodigo}
          >
            {copiado ? (
              <>
                <Check className="h-4 w-4 text-emerald-500" />
                Código copiado!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copiar código Pix
              </>
            )}
          </Button>

          {linkZap && (
            <a href={linkZap} target="_blank" rel="noopener noreferrer" className="w-full">
              <Button type="button" variant="outline" className="w-full gap-2 border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-500">
                <MessageCircle className="h-4 w-4" />
                Enviar cobrança por WhatsApp
              </Button>
            </a>
          )}

          <Button
            type="button"
            className="w-full gap-2"
            onClick={() => imprimirRecibo({ ...venda, ...config })}
          >
            <Printer className="h-4 w-4" />
            Imprimir recibo
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
