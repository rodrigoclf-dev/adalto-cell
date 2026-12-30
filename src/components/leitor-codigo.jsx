// Campo pra bipar o código de barras (leitor USB/Bluetooth digita e aperta
// Enter) ou ler pela câmera do celular. Chama onProduto(produto) quando acha.
import { useEffect, useRef, useState } from "react"
import { Barcode, Camera, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { acharProdutoPorCodigo, cameraDisponivel, lerCodigoPelaCamera } from "@/lib/codigo-barras"

export function LeitorCodigo({ produtos, onProduto, className = "" }) {
  const [codigo, setCodigo] = useState("")
  const [aviso, setAviso] = useState(null)
  const [camera, setCamera] = useState(false)
  const videoRef = useRef(null)
  const pararRef = useRef(null)
  const temCamera = cameraDisponivel()

  function procurar(texto) {
    const p = acharProdutoPorCodigo(produtos, texto)
    if (p) {
      onProduto(p)
      setAviso({ ok: true, texto: `${p.nome} adicionado` })
    } else {
      setAviso({ ok: false, texto: `Nenhum produto com o código ${String(texto).trim()}` })
    }
    setCodigo("")
  }

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 2500)
    return () => clearTimeout(t)
  }, [aviso])

  useEffect(() => {
    if (!camera || !videoRef.current) return
    let ativo = true
    lerCodigoPelaCamera(
      videoRef.current,
      (lido) => { if (ativo) { setCamera(false); procurar(lido) } },
      (msg) => { if (ativo) { setCamera(false); setAviso({ ok: false, texto: msg }) } }
    ).then((parar) => { pararRef.current = parar; if (!ativo) parar() })
    return () => { ativo = false; pararRef.current?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera])

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Barcode className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-9 pl-8"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Bipe o código de barras (ou digite e aperte Enter)"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                if (codigo.trim()) procurar(codigo)
              }
            }}
          />
        </div>
        {temCamera && (
          <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => setCamera((v) => !v)}>
            {camera ? <X className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            {camera ? "Fechar" : "Câmera"}
          </Button>
        )}
      </div>
      {camera && (
        <div className="relative overflow-hidden rounded-md border border-border bg-black">
          <video ref={videoRef} className="h-44 w-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-x-6 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80 shadow-[0_0_8px_red]" />
          <p className="absolute inset-x-0 bottom-1 text-center text-[11px] text-white/80">Aponte pro código de barras</p>
        </div>
      )}
      {aviso && (
        <p className={`text-xs font-medium ${aviso.ok ? "text-emerald-500" : "text-red-500"}`} role="status">{aviso.texto}</p>
      )}
    </div>
  )
}
