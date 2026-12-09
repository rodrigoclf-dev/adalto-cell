import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"
import { Check, CheckCircle2, Clock, Loader2, MapPin, MessageCircle, PackageCheck, Search, ShieldCheck, Smartphone, Wrench, X, XCircle } from "lucide-react"
import { carregarRastreio, responderOrcamento } from "@/lib/rastreio"

const ETAPAS = [
  { chave: "recebido", rotulo: "Recebido", icone: Smartphone },
  { chave: "Aguardando avaliação", rotulo: "Em análise", icone: Search },
  { chave: "Em conserto", rotulo: "Consertando", icone: Wrench },
  { chave: "Pronto p/ retirada", rotulo: "Pronto", icone: PackageCheck },
  { chave: "Entregue", rotulo: "Entregue", icone: CheckCircle2 },
]
const FRASE = {
  "Aguardando avaliação": "Nosso técnico está analisando o seu aparelho.",
  "Aguardando peça": "Estamos esperando a peça chegar para fazer o conserto.",
  "Em conserto": "Seu aparelho está na bancada sendo consertado.",
  "Pronto p/ retirada": "Tudo pronto! Pode vir buscar o seu aparelho 🎉",
  Entregue: "Aparelho entregue. Obrigado pela confiança!",
  Cancelado: "Este serviço foi cancelado. Fale com a loja se tiver dúvida.",
}
const brl = (v) => Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const quando = (iso) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })

function posicao(status) {
  if (status === "Aguardando peça") return 2 // entre análise e conserto: conta como "consertando"
  const i = ETAPAS.findIndex((e) => e.chave === status)
  return i < 0 ? 1 : i
}

/** Página pública do cliente: /acompanhar/:codigo */
export function AcompanharOS() {
  const { codigo } = useParams()
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)
  const [respondendo, setRespondendo] = useState(null)
  const [confirmar, setConfirmar] = useState(null)
  const [aviso, setAviso] = useState(null)

  const abrir = () => carregarRastreio(codigo).then(({ data, erro }) => (data ? (setDados(data), setErro(null)) : setErro(erro)))
  useEffect(() => { abrir() }, [codigo]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(abrir, 30000); return () => clearInterval(t) }, [codigo]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (dados) document.title = `Seu ${dados.os.aparelho} · ${dados.loja.nome}` }, [dados])

  async function responder(aprovado) {
    setRespondendo(aprovado ? "sim" : "nao")
    const { data, erro } = await responderOrcamento(codigo, aprovado)
    setRespondendo(null); setConfirmar(null)
    if (erro) return setAviso({ tipo: "erro", texto: erro })
    setDados(data)
    setAviso({ tipo: "ok", texto: aprovado ? "Orçamento aprovado! Já vamos começar o conserto." : "Tudo bem, avisamos a loja. Pode buscar o aparelho quando quiser." })
  }

  if (erro && !dados) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-zinc-50 px-6 text-center text-zinc-900">
        <XCircle className="size-12 text-zinc-300" />
        <p className="text-lg font-semibold">{erro}</p>
      </div>
    )
  }
  if (!dados) return <div className="flex min-h-dvh items-center justify-center bg-zinc-50"><Loader2 className="size-8 animate-spin text-violet-600" /></div>

  const { loja, os, eventos } = dados
  const cancelado = os.status === "Cancelado"
  const atual = posicao(os.status)
  const podeResponder = !cancelado && os.status !== "Entregue" && Number(os.valor_orcado) > 0 && !os.orcamento_resposta
  const zapLoja = loja.whatsapp ? `https://wa.me/${(() => { const d = loja.whatsapp.replace(/\D/g, ""); return d.startsWith("55") ? d : `55${d}` })()}?text=${encodeURIComponent(`Oi! Sobre o conserto do meu ${os.aparelho} (OS ${os.numero}):`)}` : null

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-900 [color-scheme:light]">
      <header className="bg-zinc-950 px-5 pb-16 pt-6 text-white">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          {loja.logo_url ? <img src={loja.logo_url} alt="" className="size-11 rounded-xl bg-white object-contain p-0.5" /> : <span className="flex size-11 items-center justify-center rounded-xl bg-violet-600"><Smartphone className="size-6" /></span>}
          <div className="min-w-0">
            <p className="truncate font-bold">{loja.nome}</p>
            <p className="text-sm text-zinc-400">Acompanhamento do conserto · OS {os.numero}</p>
          </div>
        </div>
        <div className="mx-auto mt-6 max-w-lg">
          <p className="text-zinc-400">{os.cliente ? `Olá, ${os.cliente}! Seu` : "Seu"}</p>
          <h1 className="text-3xl font-black tracking-tight">{os.aparelho}</h1>
          <p className="mt-1 text-zinc-300">{FRASE[os.status] ?? os.status}</p>
        </div>
      </header>

      <main className="mx-auto -mt-10 flex max-w-lg flex-col gap-4 px-4 pb-10">
        {/* Etapas */}
        <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-zinc-200">
          {cancelado ? (
            <p className="flex items-center gap-2 font-semibold text-red-600"><XCircle className="size-5" /> Serviço cancelado</p>
          ) : (
            <ol className="flex items-start justify-between">
              {ETAPAS.map((e, i) => {
                const feito = i < atual || (i === atual && os.status === "Entregue")
                const agora = i === atual && os.status !== "Entregue"
                const Icone = e.icone
                return (
                  <li key={e.chave} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
                    {i > 0 && <span className={`absolute right-1/2 top-5 h-1 w-full -translate-y-1/2 ${i <= atual ? "bg-violet-600" : "bg-zinc-200"}`} />}
                    <span className={`relative z-10 flex size-10 items-center justify-center rounded-full ${feito ? "bg-violet-600 text-white" : agora ? "bg-violet-600 text-white ring-4 ring-violet-200" : "bg-zinc-100 text-zinc-400"}`}>
                      {feito ? <Check className="size-5" /> : <Icone className="size-5" />}
                    </span>
                    <span className={`text-[11px] font-semibold leading-tight ${i <= atual ? "text-zinc-900" : "text-zinc-400"}`}>{e.rotulo}</span>
                  </li>
                )
              })}
            </ol>
          )}
          {os.status === "Aguardando peça" && <p className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"><Clock className="size-4 shrink-0" /> Aguardando a peça chegar</p>}
        </section>

        {aviso && (
          <p className={`rounded-2xl p-4 text-sm font-semibold ${aviso.tipo === "erro" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{aviso.texto}</p>
        )}

        {/* Orçamento */}
        {Number(os.valor_orcado) > 0 && os.status !== "Entregue" && !cancelado && (
          <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-zinc-200">
            <p className="text-sm font-semibold text-zinc-500">Orçamento</p>
            <p className="mt-1 text-4xl font-black">{brl(os.valor_orcado)}</p>
            {os.defeito && <p className="mt-1 text-sm text-zinc-600">{os.defeito}</p>}
            {podeResponder ? (
              confirmar ? (
                <div className="mt-4 rounded-2xl bg-zinc-50 p-4">
                  <p className="font-semibold">{confirmar === "sim" ? `Aprovar o conserto por ${brl(os.valor_orcado)}?` : "Recusar o orçamento?"}</p>
                  <p className="mt-1 text-sm text-zinc-600">{confirmar === "sim" ? "A loja começa o conserto assim que você confirmar." : "O aparelho fica disponível para você buscar."}</p>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => setConfirmar(null)} className="h-12 flex-1 rounded-xl border border-zinc-300 font-semibold">Voltar</button>
                    <button type="button" disabled={Boolean(respondendo)} onClick={() => responder(confirmar === "sim")}
                      className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-xl font-bold text-white ${confirmar === "sim" ? "bg-emerald-600" : "bg-red-600"}`}>
                      {respondendo && <Loader2 className="size-4 animate-spin" />} Confirmar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setConfirmar("nao")} className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-zinc-300 font-bold text-zinc-700"><X className="size-5" /> Recusar</button>
                  <button type="button" onClick={() => setConfirmar("sim")} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-600 font-bold text-white"><Check className="size-5" /> Aprovar</button>
                </div>
              )
            ) : os.orcamento_resposta ? (
              <p className={`mt-3 flex items-center gap-2 font-semibold ${os.orcamento_resposta === "aprovado" ? "text-emerald-700" : "text-red-600"}`}>
                {os.orcamento_resposta === "aprovado" ? <CheckCircle2 className="size-5" /> : <XCircle className="size-5" />}
                {os.orcamento_resposta === "aprovado" ? "Você aprovou" : "Você recusou"} em {quando(os.orcamento_resposta_em)}
              </p>
            ) : null}
          </section>
        )}

        {os.status === "Entregue" && (
          <section className="flex items-start gap-3 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-zinc-200">
            <ShieldCheck className="size-6 shrink-0 text-violet-600" />
            <div>
              <p className="font-semibold">Serviço concluído{Number(os.valor_final) > 0 ? ` · ${brl(os.valor_final)}` : ""}</p>
              {loja.garantia_dias > 0 && <p className="text-sm text-zinc-600">Garantia de {loja.garantia_dias} dias{os.entregue_em ? ` a partir de ${new Date(os.entregue_em).toLocaleDateString("pt-BR")}` : ""}.</p>}
            </div>
          </section>
        )}

        {/* Histórico */}
        {eventos.length > 0 && (
          <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-zinc-200">
            <p className="mb-3 text-sm font-semibold text-zinc-500">Histórico</p>
            <ol className="flex flex-col gap-3 border-l-2 border-zinc-200 pl-4">
              {[...eventos].reverse().map((e, i) => (
                <li key={i} className="relative">
                  <span className={`absolute -left-[23px] top-1 size-3 rounded-full ${i === 0 ? "bg-violet-600" : "bg-zinc-300"}`} />
                  <p className={i === 0 ? "font-semibold" : "text-zinc-700"}>{e.texto === "Aguardando avaliação" ? "Em análise" : e.texto}</p>
                  <p className="text-xs text-zinc-500">{quando(e.em)}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {zapLoja && (
          <a href={zapLoja} target="_blank" rel="noreferrer" className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 font-bold text-white">
            <MessageCircle className="size-5" /> Falar com a loja
          </a>
        )}
        {(loja.endereco || loja.horario) && (
          <div className="flex flex-col gap-1 px-1 text-sm text-zinc-500">
            {loja.endereco && <p className="flex items-center gap-2"><MapPin className="size-4" /> {loja.endereco}</p>}
            {loja.horario && <p className="flex items-center gap-2"><Clock className="size-4" /> {loja.horario}</p>}
          </div>
        )}
        <p className="text-center text-xs text-zinc-400">Esta página atualiza sozinha.</p>
      </main>
    </div>
  )
}
