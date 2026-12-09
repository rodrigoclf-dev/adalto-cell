import { useEffect, useRef, useState } from "react"
import { QRCodeCanvas } from "qrcode.react"
import { Camera, Copy, ExternalLink, ImageOff, Loader2, Store } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { useEmpresa } from "@/contexts/empresa-context"
import { brl, carregarConfigVitrine, enviarFotoProduto, linkVitrine, mostrarNaVitrine, salvarVitrine, tirarFotoProduto } from "@/lib/vitrine"

const sugerirSlug = (nome) => String(nome || "minha-loja").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")

/** Botão "Vitrine online" na tela de Produtos: liga a vitrine, fotos e quais produtos aparecem. */
export function VitrineDialog() {
  const { empresaId } = useEmpresa()
  const [aberto, setAberto] = useState(false)
  const [dados, setDados] = useState(null)
  const [slug, setSlug] = useState("")
  const [ativa, setAtiva] = useState(false)
  const [salvo, setSalvo] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [ocupado, setOcupado] = useState(null)
  const [busca, setBusca] = useState("")
  const arquivo = useRef(null)
  const alvoFoto = useRef(null)
  const qr = useRef(null)

  useEffect(() => {
    if (!aberto || !empresaId) return
    carregarConfigVitrine(empresaId).then(({ data, erro }) => {
      if (erro) return setAviso(erro)
      setDados(data)
      setAtiva(Boolean(data.config.vitrine_ativa))
      setSlug(data.config.vitrine_slug || sugerirSlug(data.config.nome_loja))
      setSalvo(data.config.vitrine_ativa && data.config.vitrine_slug ? data.config.vitrine_slug : null)
    })
  }, [aberto, empresaId])

  async function salvar(novaAtiva = ativa) {
    setOcupado("salvar"); setAviso(null)
    const { data, erro } = await salvarVitrine(empresaId, novaAtiva, slug)
    setOcupado(null)
    if (erro) return setAviso(erro)
    setSlug(data); setAtiva(novaAtiva); setSalvo(novaAtiva ? data : null)
  }

  function trocarProduto(id, mudanca) {
    setDados((d) => ({ ...d, produtos: d.produtos.map((p) => (p.id === id ? { ...p, ...mudanca } : p)) }))
  }
  async function alternar(p) {
    trocarProduto(p.id, { na_vitrine: !p.na_vitrine })
    const { erro } = await mostrarNaVitrine(p.id, !p.na_vitrine)
    if (erro) { trocarProduto(p.id, { na_vitrine: p.na_vitrine }); setAviso(erro) }
  }
  async function aoEscolherFoto(e) {
    const f = e.target.files?.[0]; e.target.value = ""
    const p = alvoFoto.current
    if (!f || !p) return
    setOcupado(p.id)
    const { data, erro } = await enviarFotoProduto(empresaId, p.id, f)
    setOcupado(null)
    if (erro) return setAviso(erro)
    trocarProduto(p.id, { foto_url: data })
  }
  async function tirarFoto(p) {
    const { erro } = await tirarFotoProduto(p.id)
    if (erro) return setAviso(erro)
    trocarProduto(p.id, { foto_url: null })
  }
  function baixarQr() {
    const c = qr.current?.querySelector("canvas"); if (!c) return
    const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = "qr-vitrine.png"; a.click()
  }

  const link = salvo ? linkVitrine(salvo) : null
  const produtos = (dados?.produtos ?? []).filter((p) => !busca.trim() || `${p.nome} ${p.marca ?? ""} ${p.modelo ?? ""}`.toLowerCase().includes(busca.trim().toLowerCase()))
  const visiveis = (dados?.produtos ?? []).filter((p) => p.na_vitrine && p.estoque > 0 && p.preco > 0).length

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2"><Store className="size-4" /> Vitrine online</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Vitrine online</DialogTitle>
          <DialogDescription>Uma página com seus produtos em estoque pra mandar no Instagram e no status do WhatsApp. O cliente toca em "Quero esse" e já cai no seu WhatsApp falando do produto. Custo e quantidade nunca aparecem.</DialogDescription>
        </DialogHeader>
        {aviso && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{aviso}</p>}
        {!dados ? <div className="flex justify-center py-10"><Loader2 className="size-6 animate-spin" /></div> : (
          <div className="space-y-5">
            {!dados.config.whatsapp && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">Coloque o WhatsApp da loja em Configurações, senão o botão "Quero esse" não aparece.</p>}
            <div className="space-y-3 rounded-xl border p-4">
              <label className="flex items-center justify-between gap-3">
                <span className="font-medium">Vitrine ligada</span>
                <Switch checked={ativa} disabled={ocupado === "salvar"} onCheckedChange={(v) => salvar(v)} />
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="flex flex-1 items-center rounded-md border bg-muted/40 pl-3 text-sm text-muted-foreground">
                  <span className="shrink-0">{window.location.host}/loja/</span>
                  <Input value={slug} onChange={(e) => setSlug(e.target.value)} className="border-0 bg-transparent px-1 shadow-none focus-visible:ring-0" />
                </div>
                <Button onClick={() => salvar()} disabled={ocupado === "salvar"}>{ocupado === "salvar" ? "Salvando..." : "Salvar endereço"}</Button>
              </div>
              {link && (
                <div className="flex flex-col items-center gap-4 rounded-lg bg-muted/40 p-3 sm:flex-row">
                  <div ref={qr} className="rounded-lg bg-white p-2"><QRCodeCanvas value={link} size={112} /></div>
                  <div className="flex w-full flex-col gap-2">
                    <p className="break-all text-sm font-medium">{link}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => navigator.clipboard?.writeText(link).then(() => setAviso(null))}><Copy className="size-3.5" /> Copiar link</Button>
                      <Button size="sm" variant="outline" className="gap-1.5" asChild><a href={link} target="_blank" rel="noreferrer"><ExternalLink className="size-3.5" /> Abrir</a></Button>
                      <Button size="sm" variant="outline" onClick={baixarQr}>Baixar QR</Button>
                    </div>
                    <p className="text-xs text-muted-foreground">Cole o link na bio do Instagram e no status. O QR dá pra imprimir no balcão.</p>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium">Produtos <span className="text-sm font-normal text-muted-foreground">({visiveis} aparecendo)</span></p>
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar..." className="h-8 max-w-44" />
              </div>
              <p className="text-xs text-muted-foreground">Sem estoque some sozinho da vitrine. Com foto vende muito mais: toque na câmera e tire a foto pelo celular.</p>
              <input ref={arquivo} type="file" accept="image/*" className="hidden" onChange={aoEscolherFoto} />
              <ul className="divide-y rounded-xl border">
                {produtos.map((p) => (
                  <li key={p.id} className={`flex items-center gap-3 p-2.5 ${p.estoque > 0 ? "" : "opacity-50"}`}>
                    <button type="button" title="Trocar foto" onClick={() => { alvoFoto.current = p; arquivo.current?.click() }}
                      className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
                      {ocupado === p.id ? <Loader2 className="size-4 animate-spin" /> : p.foto_url ? <img src={p.foto_url} alt="" className="size-full object-cover" /> : <Camera className="size-4 text-muted-foreground" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.nome}</p>
                      <p className="text-xs text-muted-foreground">{p.categoria === "Smartphone" ? "Celular" : p.categoria} · {brl(p.preco)} · {p.estoque > 0 ? `${p.estoque} em estoque` : "sem estoque"}</p>
                    </div>
                    {p.foto_url && <Button size="icon" variant="ghost" title="Tirar foto" onClick={() => tirarFoto(p)}><ImageOff className="size-4" /></Button>}
                    <Switch checked={p.na_vitrine} onCheckedChange={() => alternar(p)} aria-label="Mostrar na vitrine" />
                  </li>
                ))}
                {produtos.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">Nenhum produto.</li>}
              </ul>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
