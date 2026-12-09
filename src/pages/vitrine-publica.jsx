import { useEffect, useMemo, useState } from "react"
import { useParams } from "react-router-dom"
import { Camera as Instagram, Clock, Loader2, MapPin, MessageCircle, Search, Smartphone } from "lucide-react"
import { brl, carregarVitrinePublica, linkZap } from "@/lib/vitrine"

/** Vitrine pública da loja (sem login): /loja/:slug */
export function VitrinePublica() {
  const { slug } = useParams()
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [categoria, setCategoria] = useState("Todos")

  useEffect(() => {
    carregarVitrinePublica(slug).then(({ data, erro }) => (data ? setDados(data) : setErro(erro)))
  }, [slug])
  useEffect(() => { if (dados) document.title = `${dados.loja.nome} · Vitrine` }, [dados])

  const categorias = useMemo(() => ["Todos", ...new Set((dados?.produtos ?? []).map((p) => p.categoria).filter(Boolean))], [dados])
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return (dados?.produtos ?? []).filter((p) =>
      (categoria === "Todos" || p.categoria === categoria) &&
      (!q || [p.nome, p.marca, p.modelo, p.categoria].filter(Boolean).join(" ").toLowerCase().includes(q)))
  }, [dados, busca, categoria])

  if (erro) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-white px-6 text-center text-zinc-900">
        <Smartphone className="size-12 text-zinc-300" />
        <p className="text-lg font-semibold">{erro}</p>
        <p className="text-sm text-zinc-500">Confira o link com a loja.</p>
      </div>
    )
  }
  if (!dados) return <div className="flex min-h-dvh items-center justify-center bg-white"><Loader2 className="size-8 animate-spin text-violet-600" /></div>

  const { loja } = dados
  const zap = (texto) => linkZap(loja.whatsapp, texto)
  const insta = loja.instagram ? `https://instagram.com/${String(loja.instagram).replace(/^@|https?:\/\/(www\.)?instagram\.com\//g, "").replace(/\/$/, "")}` : null

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-900 [color-scheme:light]">
      <header className="bg-zinc-950 text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-5 pb-8 pt-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-4">
            {loja.logo_url ? <img src={loja.logo_url} alt="" className="size-16 rounded-2xl bg-white object-contain p-1" /> : <span className="flex size-16 items-center justify-center rounded-2xl bg-violet-600"><Smartphone className="size-8" /></span>}
            <div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{loja.nome}</h1>
              <p className="text-zinc-400">{loja.slogan || "Celulares, acessórios e assistência"}</p>
            </div>
          </div>
          <div className="flex gap-2">
            {zap && <a href={zap("Oi! Vim pela vitrine e queria tirar uma dúvida.")} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-full bg-emerald-500 px-5 font-semibold text-white hover:bg-emerald-400"><MessageCircle className="size-5" /> WhatsApp</a>}
            {insta && <a href={insta} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-full border border-white/20 px-4 font-semibold hover:bg-white/10" aria-label="Instagram"><Instagram className="size-5" /></a>}
          </div>
        </div>
      </header>

      <div className="sticky top-0 z-10 border-b border-zinc-200 bg-zinc-50/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-3">
          <label className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procure: iPhone, Samsung, capinha, fone..." type="search"
              className="h-12 w-full rounded-full border border-zinc-300 bg-white pl-11 pr-4 text-base outline-none focus:border-violet-500" />
          </label>
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {categorias.map((c) => (
              <button key={c} type="button" onClick={() => setCategoria(c)}
                className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold ${categoria === c ? "bg-zinc-900 text-white" : "border border-zinc-300 bg-white text-zinc-700"}`}>{c}</button>
            ))}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-5 py-6">
        {lista.length === 0 ? (
          <p className="py-16 text-center text-zinc-500">{dados.produtos.length ? "Nada encontrado com essa busca." : "A vitrine está sendo montada. Chame no WhatsApp!"}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {lista.map((p) => {
              const titulo = [p.nome, p.modelo && !p.nome.toLowerCase().includes(String(p.modelo).toLowerCase()) ? p.modelo : null].filter(Boolean).join(" ")
              return (
                <li key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                  <div className="relative aspect-square bg-zinc-100">
                    {p.foto_url ? <img src={p.foto_url} alt={titulo} loading="lazy" className="size-full object-cover" /> : (
                      <div className="flex size-full flex-col items-center justify-center gap-1 text-zinc-300"><Smartphone className="size-14" strokeWidth={1.2} /><span className="text-xs font-semibold uppercase text-zinc-400">{p.marca || p.categoria}</span></div>
                    )}
                    {p.ultimas && <span className="absolute left-2 top-2 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-zinc-900">Últimas unidades</span>}
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    {p.marca && <p className="text-xs font-semibold text-violet-600">{p.marca}</p>}
                    <p className="line-clamp-2 font-semibold leading-snug">{titulo}</p>
                    <p className="mt-auto pt-2 text-xl font-black">{brl(p.preco)}</p>
                    {zap && (
                      <a href={zap(`Oi! Vi na vitrine: ${titulo} por ${brl(p.preco)}. Ainda tem?`)} target="_blank" rel="noreferrer"
                        className="mt-2 flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-sm font-bold text-white hover:bg-emerald-400">
                        <MessageCircle className="size-4" /> Quero esse
                      </a>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-6 text-sm text-zinc-600">
          {loja.endereco && <p className="flex items-center gap-2"><MapPin className="size-4" /> {loja.endereco}{loja.cidade ? ` · ${loja.cidade}` : ""}</p>}
          {loja.horario && <p className="flex items-center gap-2"><Clock className="size-4" /> {loja.horario}</p>}
          <p className="text-xs text-zinc-400">Preços e disponibilidade podem mudar. Confirme pelo WhatsApp.</p>
        </div>
      </footer>
    </div>
  )
}
