import { useState, useEffect, useMemo } from "react"
import {
  Dialog,
  DialogContent,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Check,
  Save,
  Store,
  Phone,
  Bell,
  Info,
  Upload,
  Moon,
  Sun,
  MessageCircle,
  Mail,
  Receipt,
  CreditCard,
  Sparkles,
  Camera,
  Globe,
  Music2,
  ImageIcon,
  Link2,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useTheme } from "@/contexts/theme-context"
import { useAuth } from "@/contexts/auth-context"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"

const CATEGORIAS_EMPRESA = ["Loja", "Assistência Técnica", "Restaurante", "Bar/Boteco", "Serviços", "Outro"]
import { VERSAO_ATUAL, CHANGELOG, CREDITOS, FEEDBACK_WHATSAPP, FEEDBACK_EMAIL } from "@/lib/version"

const FORMAS_PAGAMENTO = [
  { id: "dinheiro", label: "Dinheiro" },
  { id: "pix", label: "Pix" },
  { id: "credito", label: "Cartão de crédito" },
  { id: "debito", label: "Cartão de débito" },
  { id: "maquininha", label: "Maquininha" },
  { id: "fiado", label: "Fiado / conta" },
]

const WEBHOOK_MAQUININHA_BASE =
  "https://wlystegrhhqwszvcdbdg.supabase.co/functions/v1/mp-webhook"

function webhookMaquininhaUrl(empresaId) {
  return empresaId ? `${WEBHOOK_MAQUININHA_BASE}?empresa_id=${empresaId}` : WEBHOOK_MAQUININHA_BASE
}

const SECOES = [
  { id: "loja", label: "Loja", icon: Store },
  { id: "contato", label: "Contato & Redes", icon: Phone },
  { id: "vendas", label: "Vendas & Recibo", icon: Receipt },
  { id: "maquininha", label: "Maquininha & Pix", icon: CreditCard },
  { id: "notificacoes", label: "Notificações", icon: Bell },
  { id: "sobre", label: "Sobre", icon: Info },
]

export function ConfiguracoesDialog({ trigger }) {
  const { theme, toggleTheme } = useTheme()
  const { usuario } = useAuth()
  const { empresaId, empresa, recarregarEmpresa } = useEmpresa()
  const { equipe } = useOperador()

  // Só Dono/Gerente podem alterar a categoria da empresa — mesma regra de
  // permissão usada em /equipe, derivada da equipe já carregada (sem
  // consulta extra).
  const meuPapel = useMemo(
    () => equipe.find((m) => m.usuario_id === usuario?.id)?.papel ?? null,
    [equipe, usuario?.id]
  )
  const podeEditarCategoria = meuPapel === "Dono" || meuPapel === "Gerente"

  const [categoria, setCategoria] = useState("Outro")
  const [categoriaOriginal, setCategoriaOriginal] = useState("Outro")
  const [open, setOpen] = useState(false)
  const [secaoAtiva, setSecaoAtiva] = useState("loja")
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [erro, setErro] = useState(null)
  const [enviandoLogo, setEnviandoLogo] = useState(false)
  const [erroLogo, setErroLogo] = useState(null)
  const [copiado, setCopiado] = useState(false)
  const [configExiste, setConfigExiste] = useState(false)

  // Loja / identidade
  const [nomeLoja, setNomeLoja] = useState("")
  const [slogan, setSlogan] = useState("")
  const [cidade, setCidade] = useState("")
  const [cnpj, setCnpj] = useState("")
  const [chavePix, setChavePix] = useState("")
  const [logoUrl, setLogoUrl] = useState("")

  // Contato
  const [whatsapp, setWhatsapp] = useState("")
  const [instagram, setInstagram] = useState("")
  const [facebook, setFacebook] = useState("")
  const [tiktok, setTiktok] = useState("")
  const [emailComercial, setEmailComercial] = useState("")
  const [endereco, setEndereco] = useState("")
  const [horarioFuncionamento, setHorarioFuncionamento] = useState("")

  // Vendas & recibo
  const [formaPagamentoPadrao, setFormaPagamentoPadrao] = useState("dinheiro")
  const [mensagemRecibo, setMensagemRecibo] = useState("")
  const [garantiaPadraoDias, setGarantiaPadraoDias] = useState(90)
  const [metaMensal, setMetaMensal] = useState(0)

  // Maquininha / Pix
  const [mpValorCartaoCusto, setMpValorCartaoCusto] = useState("")
  const [mpDeviceId, setMpDeviceId] = useState("")
  const [mpMercadoPagoToken, setMpMercadoPagoToken] = useState("")
  const [mpMercadoPagoPublicKey, setMpMercadoPagoPublicKey] = useState("")

  // Notificações
  const [mostrarAlertaEstoque, setMostrarAlertaEstoque] = useState(true)
  const [estoqueMinimo, setEstoqueMinimo] = useState(5)

  useEffect(() => {
    if (open) {
      setSecaoAtiva("loja")
      carregarConfig()
      const categoriaAtual = empresa?.categoria || "Outro"
      setCategoria(categoriaAtual)
      setCategoriaOriginal(categoriaAtual)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, empresaId])

  async function carregarConfig() {
    setCarregando(true)
    if (!empresaId) {
      setErro(null)
      setCarregando(false)
      return
    }

    const { data, error } = await supabase
      .from("configuracoes")
      .select("*")
      .eq("empresa_id", empresaId)
      .maybeSingle()

    if (error) {
      setErro(error.message)
      setCarregando(false)
      return
    }

    setNomeLoja(data?.nome_loja ?? "")
    setSlogan(data?.slogan ?? "")
    setCidade(data?.cidade ?? "")
    setCnpj(data?.cnpj ?? "")
    setChavePix(data?.chave_pix ?? "")
    setLogoUrl(data?.logo_url ?? "")
    setWhatsapp(data?.whatsapp ?? "")
    setInstagram(data?.instagram ?? "")
    setFacebook(data?.facebook ?? "")
    setTiktok(data?.tiktok ?? "")
    setEmailComercial(data?.email_comercial ?? "")
    setEndereco(data?.endereco ?? "")
    setHorarioFuncionamento(data?.horario_funcionamento ?? "")
    setFormaPagamentoPadrao(data?.forma_pagamento_padrao ?? "dinheiro")
    setMensagemRecibo(data?.mensagem_recibo ?? "Obrigado pela preferência!")
    setGarantiaPadraoDias(data?.garantia_padrao_dias ?? 90)
    setMetaMensal(data?.meta_mensal ?? 0)
    setMpValorCartaoCusto(data?.mp_valor_cartao_custo ?? "")
    setMpDeviceId(data?.mp_device_id ?? "")
    setMpMercadoPagoToken(data?.mp_mercado_pago_token ?? "")
    setMpMercadoPagoPublicKey(data?.mp_mercado_pago_public_key ?? "")
    setMostrarAlertaEstoque(data?.mostrar_alerta_estoque ?? true)
    setEstoqueMinimo(data?.estoque_minimo ?? 5)
    setConfigExiste(Boolean(data))
    setErro(null)
    setCarregando(false)
  }

  async function handleUploadLogo(e) {
    const arquivo = e.target.files?.[0]
    if (!arquivo) return

    setErroLogo(null)
    setEnviandoLogo(true)

    const extensao = arquivo.name.split(".").pop()
    const caminho = `logo/logo-${Date.now()}.${extensao}`

    const { error: erroUpload } = await supabase.storage.from("assets").upload(caminho, arquivo, {
      upsert: true,
    })

    if (erroUpload) {
      setErroLogo(
        'Não consegui enviar a logo. Confira se o bucket "assets" existe e está público no Supabase (veja migracao_configuracoes.sql).'
      )
      setEnviandoLogo(false)
      return
    }

    const { data: publicData } = supabase.storage.from("assets").getPublicUrl(caminho)
    setLogoUrl(publicData.publicUrl)
    setEnviandoLogo(false)
  }

  async function handleSalvar(e) {
    e.preventDefault()
    setSalvando(true)
    setSalvo(false)

    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      setSalvando(false)
      return
    }

    const dados = {
      nome_loja: nomeLoja.trim(),
      slogan: slogan.trim(),
      cidade: cidade.trim(),
      cnpj: cnpj.trim(),
      chave_pix: chavePix.trim(),
      logo_url: logoUrl.trim(),
      whatsapp: whatsapp.trim(),
      instagram: instagram.trim(),
      facebook: facebook.trim(),
      tiktok: tiktok.trim(),
      email_comercial: emailComercial.trim(),
      endereco: endereco.trim(),
      horario_funcionamento: horarioFuncionamento.trim(),
      forma_pagamento_padrao: formaPagamentoPadrao,
      mensagem_recibo: mensagemRecibo.trim() || "Obrigado pela preferência!",
      garantia_padrao_dias: Number(garantiaPadraoDias) || 90,
      meta_mensal: Number(metaMensal) || 0,
      mp_valor_cartao_custo: Number(mpValorCartaoCusto) || 0,
      mp_device_id: mpDeviceId.trim(),
      mp_mercado_pago_token: mpMercadoPagoToken.trim(),
      mp_mercado_pago_public_key: mpMercadoPagoPublicKey.trim(),
      mostrar_alerta_estoque: mostrarAlertaEstoque,
      estoque_minimo: Number(estoqueMinimo) || 5,
      atualizado_em: new Date().toISOString(),
    }

    const { error } = configExiste
      ? await supabase.from("configuracoes").update(dados).eq("empresa_id", empresaId)
      : await supabase.from("configuracoes").insert({ ...dados, empresa_id: empresaId })

    if (error) {
      alert("Erro ao salvar configurações: " + error.message)
      setSalvando(false)
      return
    }

    // Categoria vive em `empresas`, não em `configuracoes` — salva à parte,
    // só se realmente mudou, e só se o usuário tem permissão (o backend
    // valida de novo, isso aqui só evita uma chamada desnecessária).
    if (podeEditarCategoria && categoria !== categoriaOriginal) {
      const { error: erroCategoria } = await supabase.rpc("atualizar_categoria_empresa", {
        p_categoria: categoria,
      })
      if (erroCategoria) {
        alert("Configurações salvas, mas não foi possível atualizar a categoria: " + erroCategoria.message)
      } else {
        setCategoriaOriginal(categoria)
        recarregarEmpresa?.()
      }
    }

    setConfigExiste(true)
    setSalvando(false)
    setSalvo(true)
    setTimeout(() => setSalvo(false), 2000)
  }

  const linkFeedback = FEEDBACK_WHATSAPP
    ? `https://wa.me/${FEEDBACK_WHATSAPP}?text=${encodeURIComponent("Feedback sobre o sistema: ")}`
    : FEEDBACK_EMAIL
      ? `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent("Feedback sobre o sistema")}`
      : null

  function handleCopiarWebhook() {
    navigator.clipboard?.writeText(webhookMaquininhaUrl(empresaId)).then(() => {
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl p-0 overflow-hidden">
        <div className="flex h-[580px]">
          <div className="w-52 shrink-0 border-r border-border bg-muted/30 p-3 space-y-1 overflow-y-auto">
            <p className="text-xs font-semibold text-muted-foreground px-2 py-2 uppercase tracking-wider">
              Configurações
            </p>
            {SECOES.map((secao) => (
              <button
                key={secao.id}
                type="button"
                onClick={() => setSecaoAtiva(secao.id)}
                className={`w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-left transition-all ${
                  secaoAtiva === secao.id
                    ? "bg-violet-500/15 text-violet-400 font-medium shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                }`}
              >
                <secao.icon className="h-4 w-4 shrink-0" />
                {secao.label}
              </button>
            ))}
          </div>

          <div className="flex-1 p-6 overflow-y-auto">
            {carregando ? (
              <p className="text-sm text-muted-foreground text-center py-10">Carregando...</p>
            ) : erro ? (
              <p className="text-sm text-red-500 text-center py-10">Erro: {erro}</p>
            ) : (
              <form onSubmit={handleSalvar} className="space-y-6">
                {secaoAtiva === "loja" && (
                  <div className="space-y-5">
                    {/* Cartão da loja — preview ao vivo */}
                    <div className="rounded-xl border border-violet-500/20 bg-gradient-to-br from-violet-500/10 via-transparent to-emerald-500/5 p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3">
                        Preview — como aparece no recibo
                      </p>
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-14 w-14 shrink-0 rounded-full border border-border bg-muted/40 flex items-center justify-center overflow-hidden">
                            {logoUrl ? (
                              <img src={logoUrl} alt="Logo" className="h-full w-full object-cover" />
                            ) : (
                              <Store className="h-6 w-6 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold truncate">{nomeLoja || "Sua loja"}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {slogan || "Slogan da loja"}
                            </p>
                            <p className="text-[11px] text-muted-foreground/70">
                              {cidade || "Cidade"} {cnpj ? `· CNPJ ${cnpj}` : ""}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-400 shrink-0">
                          Comprovante de venda
                        </span>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h3 className="font-semibold">Identidade da loja</h3>

                      <div className="space-y-2">
                        <Label htmlFor="nomeLoja">Nome da loja</Label>
                        <Input
                          id="nomeLoja"
                          value={nomeLoja}
                          onChange={(e) => setNomeLoja(e.target.value)}
                          maxLength={25}
                          required
                        />
                        <p className="text-xs text-muted-foreground">
                          Aparece no Pix, no recibo e no WhatsApp. Máximo 25 caracteres.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="categoriaEmpresa">Categoria da empresa</Label>
                        <Select value={categoria} onValueChange={setCategoria} disabled={!podeEditarCategoria}>
                          <SelectTrigger id="categoriaEmpresa">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CATEGORIAS_EMPRESA.map((c) => (
                              <SelectItem key={c} value={c}>
                                {c}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {!podeEditarCategoria && (
                          <p className="text-xs text-muted-foreground">
                            Apenas Dono ou Gerente podem alterar a categoria da empresa.
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="slogan">Slogan</Label>
                        <Input
                          id="slogan"
                          placeholder="Ex: Conserto e assistência técnica"
                          value={slogan}
                          onChange={(e) => setSlogan(e.target.value)}
                          maxLength={60}
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="cidade">Cidade</Label>
                          <Input
                            id="cidade"
                            value={cidade}
                            onChange={(e) => setCidade(e.target.value)}
                            maxLength={15}
                            required
                          />
                          <p className="text-xs text-muted-foreground">Máximo 15 caracteres, sem acento.</p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="cnpj">CNPJ / CPF</Label>
                          <Input
                            id="cnpj"
                            placeholder="00.000.000/0001-00"
                            value={cnpj}
                            onChange={(e) => setCnpj(e.target.value)}
                          />
                          <p className="text-xs text-muted-foreground">Aparece no cabeçalho do recibo.</p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Logo</Label>
                        <div className="flex items-center gap-3">
                          <div className="h-14 w-14 rounded-lg border border-border bg-muted/40 flex items-center justify-center overflow-hidden shrink-0">
                            {logoUrl ? (
                              <img src={logoUrl} alt="Logo da loja" className="h-full w-full object-cover" />
                            ) : (
                              <ImageIcon className="h-6 w-6 text-muted-foreground" />
                            )}
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor="uploadLogo"
                              className="inline-flex items-center gap-2 text-sm cursor-pointer rounded-md border border-border px-3 py-1.5 hover:bg-muted/50"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              {enviandoLogo ? "Enviando..." : "Enviar imagem"}
                            </Label>
                            <input
                              id="uploadLogo"
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={enviandoLogo}
                              onChange={handleUploadLogo}
                            />
                            {erroLogo && <p className="text-xs text-red-500">{erroLogo}</p>}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-border p-3">
                      <div className="pr-4">
                        <p className="text-sm font-medium">Tema</p>
                        <p className="text-xs text-muted-foreground">Claro ou escuro para todo o sistema.</p>
                      </div>
                      <Button type="button" variant="outline" size="sm" className="gap-2" onClick={toggleTheme}>
                        {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                        {theme === "dark" ? "Escuro" : "Claro"}
                      </Button>
                    </div>
                  </div>
                )}

                {secaoAtiva === "contato" && (
                  <div className="space-y-4">
                    <h3 className="font-semibold">Contato, endereço e redes sociais</h3>
                    <p className="text-xs text-muted-foreground -mt-2">
                      Esses dados aparecem em recibos, no WhatsApp e nos links de divulgação da loja.
                    </p>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="whatsapp">
                          <span className="inline-flex items-center gap-1.5">
                            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                          </span>
                        </Label>
                        <Input
                          id="whatsapp"
                          placeholder="11999999999"
                          value={whatsapp}
                          onChange={(e) => setWhatsapp(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">Só números, com DDD (sem espaço, traço ou +55).</p>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="emailComercial">
                          <span className="inline-flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5" /> E-mail comercial
                          </span>
                        </Label>
                        <Input
                          id="emailComercial"
                          placeholder="contato@sualoja.com"
                          type="email"
                          value={emailComercial}
                          onChange={(e) => setEmailComercial(e.target.value)}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="instagram">
                          <span className="inline-flex items-center gap-1.5">
                            <Camera className="h-3.5 w-3.5" /> Instagram
                          </span>
                        </Label>
                        <Input
                          id="instagram"
                          placeholder="@sualoja"
                          value={instagram}
                          onChange={(e) => setInstagram(e.target.value)}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="facebook">
                          <span className="inline-flex items-center gap-1.5">
                            <Globe className="h-3.5 w-3.5" /> Facebook
                          </span>
                        </Label>
                        <Input
                          id="facebook"
                          placeholder="facebook.com/sualoja"
                          value={facebook}
                          onChange={(e) => setFacebook(e.target.value)}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="tiktok">
                          <span className="inline-flex items-center gap-1.5">
                            <Music2 className="h-3.5 w-3.5" /> TikTok
                          </span>
                        </Label>
                        <Input
                          id="tiktok"
                          placeholder="@sualoja"
                          value={tiktok}
                          onChange={(e) => setTiktok(e.target.value)}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="chavePix">Chave Pix / CNPJ</Label>
                        <Input
                          id="chavePix"
                          value={chavePix}
                          onChange={(e) => setChavePix(e.target.value)}
                          required
                        />
                        <p className="text-xs text-muted-foreground">
                          Só números se for CPF/CNPJ/telefone (sem pontos, traços ou parênteses).
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="endereco">Endereço</Label>
                      <Textarea
                        id="endereco"
                        rows={2}
                        placeholder="Rua, número, bairro, cidade"
                        value={endereco}
                        onChange={(e) => setEndereco(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="horario">Horário de funcionamento</Label>
                      <Textarea
                        id="horario"
                        rows={2}
                        placeholder={"Seg a sex: 9h às 18h\nSáb: 9h às 13h"}
                        value={horarioFuncionamento}
                        onChange={(e) => setHorarioFuncionamento(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {secaoAtiva === "vendas" && (
                  <div className="space-y-4">
                    <h3 className="font-semibold">Padrões de venda e comissões</h3>

                    <div className="space-y-2">
                      <Label>Forma de pagamento padrão</Label>
                      <Select value={formaPagamentoPadrao} onValueChange={setFormaPagamentoPadrao}>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Escolha a forma de pagamento" />
                        </SelectTrigger>
                        <SelectContent>
                          {FORMAS_PAGAMENTO.map((f) => (
                            <SelectItem key={f.id} value={f.id}>
                              {f.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        Já fica pré-selecionada na tela de venda — menos cliques por venda.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="mensagemRecibo">Mensagem do recibo</Label>
                      <Textarea
                        id="mensagemRecibo"
                        rows={3}
                        placeholder="Obrigado pela preferência!"
                        value={mensagemRecibo}
                        onChange={(e) => setMensagemRecibo(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        É a frase que aparece no rodapé do recibo impresso e no envio por WhatsApp.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="garantiaPadrao">Garantia padrão (dias)</Label>
                        <Input
                          id="garantiaPadrao"
                          type="number"
                          min="0"
                          className="w-32"
                          value={garantiaPadraoDias}
                          onChange={(e) => setGarantiaPadraoDias(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">
                          Sugestão automática ao abrir uma nova OS ou venda.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="metaMensal">Meta de vendas do mês (R$)</Label>
                        <Input
                          id="metaMensal"
                          type="number"
                          min="0"
                          step="0.01"
                          className="w-40"
                          value={metaMensal}
                          onChange={(e) => setMetaMensal(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">
                          Usada na barra de progresso do Dashboard. Deixe 0 para esconder.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {secaoAtiva === "maquininha" && (
                  <div className="space-y-4">
                    <h3 className="font-semibold">Maquininha & Pix</h3>
                    <p className="text-xs text-muted-foreground -mt-2">
                      Integração com o Mercado Pago. Cada pagamento aprovado na maquininha aparece
                      automaticamente na aba Maquininha para você registrar a venda.
                    </p>

                    <div className="rounded-xl border border-border p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-violet-400" />
                        <p className="text-sm font-medium">Webhook de pagamento</p>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Copie esta URL e cole no painel do Mercado Pago em{" "}
                        <span className="text-foreground/80">
                          Integrações → Meus projetos → Point → Configurações → Webhooks
                        </span>
                        . Marque os eventos "Pagamentos" e "Integrações Point".
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 overflow-x-auto rounded-md border border-border bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground whitespace-nowrap">
                          {webhookMaquininhaUrl(empresaId)}
                        </code>
                        <Button type="button" variant="outline" size="sm" onClick={handleCopiarWebhook}>
                          {copiado ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" /> Copiado!
                            </>
                          ) : (
                            <>
                              <Link2 className="h-3.5 w-3.5" /> Copiar
                            </>
                          )}
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Esta URL já contém o identificador da sua empresa. Cada empresa usa a
                        própria conta do Mercado Pago — nunca compartilhe este link com outra loja.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="mpMercadoPagoToken">Access Token do Mercado Pago</Label>
                      <Input
                        id="mpMercadoPagoToken"
                        type="password"
                        autoComplete="off"
                        placeholder="TEST-0000-..."
                        value={mpMercadoPagoToken}
                        onChange={(e) => setMpMercadoPagoToken(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        Access Token da CONTA do Mercado Pago desta empresa (painel do MP:{" "}
                        Desenvolvedores → Credenciais). Ele fica guardado no servidor e nunca é
                        exibido para usuários comuns.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="mpMercadoPagoPublicKey">Public Key do Mercado Pago</Label>
                      <Input
                        id="mpMercadoPagoPublicKey"
                        type="text"
                        autoComplete="off"
                        placeholder="APP_USR-0000-..."
                        value={mpMercadoPagoPublicKey}
                        onChange={(e) => setMpMercadoPagoPublicKey(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        Public Key da conta do Mercado Pago desta empresa (painel do MP:{" "}
                        Desenvolvedores → Credenciais).
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="mpDeviceId">ID da Maquininha (S/N do dispositivo Point)</Label>
                      <Input
                        id="mpDeviceId"
                        placeholder="Ex: N950NCB300547778"
                        value={mpDeviceId}
                        onChange={(e) => setMpDeviceId(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        Número de série S/N da sua Point Smart 2. Necessário para disparar cobranças direto do site.
                      </p>
                    </div>

                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 space-y-1">
                      <p className="text-xs font-medium text-amber-500">Importante para empresas novas</p>
                      <p className="text-[11px] text-muted-foreground">
                        Se esta empresa ainda não tiver Access Token, as cobranças na maquininha
                        ficam bloqueadas com o aviso "Mercado Pago não configurado" até você
                        preencher os campos acima.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="mpValorCartaoCusto">
                        Custo médio de taxa do cartão (%)
                      </Label>
                      <Input
                        id="mpValorCartaoCusto"
                        type="number"
                        min="0"
                        step="0.1"
                        className="w-32"
                        value={mpValorCartaoCusto}
                        onChange={(e) => setMpValorCartaoCusto(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        Descontado do lucro das vendas na maquininha nos relatórios. Deixe 0 se não quiser usar.
                      </p>
                    </div>
                  </div>
                )}

                {secaoAtiva === "notificacoes" && (
                  <div className="space-y-5">
                    <h3 className="font-semibold">Avisos no menu</h3>

                    <div className="flex items-center justify-between rounded-lg border border-border p-3">
                      <div className="pr-4">
                        <p className="text-sm font-medium">Alerta de estoque baixo</p>
                        <p className="text-xs text-muted-foreground">
                          Mostra um número vermelho ao lado de "Produtos" no menu quando algum item está acabando.
                        </p>
                      </div>
                      <Switch checked={mostrarAlertaEstoque} onCheckedChange={setMostrarAlertaEstoque} />
                    </div>

                    {mostrarAlertaEstoque && (
                      <div className="space-y-2">
                        <Label htmlFor="estoqueMinimo">Avisar quando o estoque for menor ou igual a</Label>
                        <Input
                          id="estoqueMinimo"
                          type="number"
                          min="0"
                          className="w-32"
                          value={estoqueMinimo}
                          onChange={(e) => setEstoqueMinimo(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">unidades por produto.</p>
                      </div>
                    )}

                    <div className="flex items-center justify-between rounded-lg border border-border p-3 opacity-60">
                      <div className="pr-4">
                        <p className="text-sm font-medium">Alerta de OS pronta pra retirada</p>
                        <p className="text-xs text-muted-foreground">
                          Mostra um número ao lado de "Assistência" quando tiver consertos prontos. Ativado automaticamente.
                        </p>
                      </div>
                      <Switch checked={true} disabled />
                    </div>
                  </div>
                )}

                {secaoAtiva === "sobre" && (
                  <div className="space-y-4">
                    <h3 className="font-semibold">Sobre o sistema</h3>

                    <div className="rounded-lg border border-border p-4 space-y-2 text-sm">
                      <p>
                        <span className="text-muted-foreground">Sistema:</span> Adalto Cell — Gestão da Loja
                      </p>
                      <p>
                        <span className="text-muted-foreground">Versão:</span> {VERSAO_ATUAL}
                      </p>
                      <p className="text-muted-foreground pt-1">{CREDITOS.descricao}</p>
                    </div>

                    {linkFeedback && (
                      <a href={linkFeedback} target="_blank" rel="noopener noreferrer">
                        <Button type="button" variant="outline" className="gap-2 w-full">
                          {FEEDBACK_WHATSAPP ? (
                            <MessageCircle className="h-4 w-4" />
                          ) : (
                            <Mail className="h-4 w-4" />
                          )}
                          Enviar feedback
                        </Button>
                      </a>
                    )}

                    <div className="space-y-3">
                      <p className="text-sm font-medium">Histórico de atualizações</p>
                      {CHANGELOG.map((entrada) => (
                        <div key={entrada.versao} className="rounded-lg border border-border p-3 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="font-medium">v{entrada.versao}</span>
                            <span className="text-xs text-muted-foreground">
                              {new Date(entrada.data).toLocaleDateString("pt-BR")}
                            </span>
                          </div>
                          <ul className="mt-2 space-y-1 list-disc list-inside text-muted-foreground">
                            {entrada.itens.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {secaoAtiva !== "sobre" && (
                  <Button type="submit" disabled={salvando} className="gap-2">
                    {salvo ? (
                      <>
                        <Check className="h-4 w-4" />
                        Salvo!
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        {salvando ? "Salvando..." : "Salvar alterações"}
                      </>
                    )}
                  </Button>
                )}
              </form>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}