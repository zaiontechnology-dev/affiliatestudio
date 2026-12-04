import { useEffect, useState } from 'react'
import { BookOpen, Database, FolderOpen, Pencil, Play, Plus, ShieldBan, Sparkles, Trash2, Video } from 'lucide-react'
import type { AppSettings, KnowledgeBase, MediaAsset, Product } from '@shared/types'
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, Notice, Page, Select, Tabs, Textarea, Toggle, useAction, useFeedback } from '../components/ui'
import { call, useQuery } from '../lib/api'
import { dt } from '../lib/format'
import type { Route } from '../components/Shell'

const STYLES = ['Objetivo', 'Persuasivo', 'Premium', 'Informal', 'Achadinhos', 'Ofertas relâmpago', 'Minimalista', 'Com emojis', 'Sem emojis']

const listToText = (l: string[]) => l.join('\n')
const textToList = (s: string) =>
  s
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean)

// ───────────────────────── Agente de Copy ─────────────────────────
export function CopyAgentPage({ go }: { go: (r: Route) => void }) {
  const [tab, setTab] = useState<'behavior' | 'knowledge' | 'forbidden'>('behavior')
  const { data: settings, reload } = useQuery<AppSettings>('settings.get')
  if (!settings) return <Loading />
  return (
    <Page
      title="Agente de Copy"
      subtitle="Defina como a IA escreve suas mensagens. As regras de segurança do Zaion sempre prevalecem: nada de preços, descontos, cupons ou promessas inventados, link e #publi obrigatórios."
    >
      {settings.ai.provider === 'none' && (
        <Notice tone="warn" title="IA desativada">
          O agente só é usado com um provedor de IA configurado.{' '}
          <button className="text-brand underline" onClick={() => go('ai')}>
            Configurar inteligência artificial
          </button>
        </Notice>
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'behavior', label: 'Comportamento' },
          { value: 'knowledge', label: 'Conhecimento' },
          { value: 'forbidden', label: 'Proibido e bloqueios' }
        ]}
      />
      {tab === 'behavior' && <BehaviorTab settings={settings} onSaved={reload} />}
      {tab === 'knowledge' && <KnowledgeTab />}
      {tab === 'forbidden' && <ForbiddenTab settings={settings} onSaved={reload} />}
    </Page>
  )
}

function BehaviorTab({ settings, onSaved }: { settings: AppSettings; onSaved: () => void }) {
  const [a, setA] = useState(settings.copyAgent)
  const { run, busy } = useAction()
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card
        title="Comportamento"
        subtitle="Tom de voz, tamanho, emojis, chamada para ação, assinatura. Escreva como se estivesse orientando um redator."
        className="lg:col-span-2"
        actions={
          <Button variant="primary" size="sm" loading={busy === 's'} onClick={() => run('s', async () => { await call('settings.update', { copyAgent: a }); onSaved() }, 'Comportamento salvo.')}>
            Salvar
          </Button>
        }
      >
        <Textarea
          rows={14}
          value={a.behavior}
          maxLength={4000}
          onChange={(e) => setA({ ...a, behavior: e.target.value })}
          placeholder={`Exemplo:
Você escreve para o grupo Jornada Ofertas, público feminino de 25 a 45 anos.
Tom animado e próximo, frases curtas, no máximo 3 emojis.
Comece com um gancho sobre o benefício do produto.
Termine com uma chamada para ação curta antes do link.
Assinatura final: 💚 Jornada Ofertas`}
        />
        <div className="mt-1 text-right text-[11px] text-muted">{a.behavior.length}/4000</div>
      </Card>
      <Card title="Uso no AutoPilot">
        <div className="space-y-4">
          <Toggle checked={a.useAiInAutopilot} onChange={(v) => setA({ ...a, useAiInAutopilot: v })} label="Usar IA nas publicações automáticas" />
          <Field label="Estilo usado pelo AutoPilot">
            <Select value={a.autopilotStyle} onChange={(e) => setA({ ...a, autopilotStyle: e.target.value })} options={STYLES.map((s) => ({ value: s, label: s }))} />
          </Field>
          <p className="text-xs text-muted">
            Desligado: o AutoPilot usa o template da campanha. Ligado: tenta a IA e, se a resposta falhar na validação (link alterado, #publi ausente, valor inventado ou termo proibido), usa o template automaticamente. Cada publicação consome tokens do provedor.
          </p>
          <Button variant="primary" className="w-full" loading={busy === 's'} onClick={() => run('s', async () => { await call('settings.update', { copyAgent: a }); onSaved() }, 'Configuração salva.')}>
            Salvar
          </Button>
        </div>
      </Card>
    </div>
  )
}

const emptyKb = { name: '', description: '', content: '', active: true }

function KnowledgeTab() {
  const { data, reload } = useQuery<{ items: KnowledgeBase[]; charLimit: number }>('knowledge.list')
  const [edit, setEdit] = useState<(typeof emptyKb & { id?: number }) | null>(null)
  const { run, busy } = useAction()
  const { confirm } = useFeedback()
  if (!data) return <Loading />
  const activeChars = data.items.filter((k) => k.active).reduce((n, k) => n + k.content.length, 0)
  return (
    <>
      <Card
        title="Bases de conhecimento"
        subtitle={`Informações de referência para a IA: público, nome e assinatura do grupo, lojas preferidas, regras da sua comunidade. Valores e promoções desta área nunca entram nas mensagens. Bases ativas: ${activeChars.toLocaleString('pt-BR')} de ${data.charLimit.toLocaleString('pt-BR')} caracteres usados.`}
        actions={
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setEdit({ ...emptyKb })}>
            Nova
          </Button>
        }
      >
        {activeChars > data.charLimit && <Notice tone="warn">As bases ativas passam do limite; o excedente não é enviado à IA. Desative ou resuma alguma base.</Notice>}
        {data.items.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {data.items.map((k) => (
              <div key={k.id} className="flex items-start gap-3 rounded-lg border border-line p-4">
                <Database className="mt-0.5 h-5 w-5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{k.name}</span>
                    {!k.active && <Badge>Inativa</Badge>}
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-muted">{k.description || k.content.slice(0, 140) || 'Sem conteúdo'}</div>
                  <div className="mt-1 text-[11px] text-muted">{k.content.length.toLocaleString('pt-BR')} caracteres · atualizada {dt(k.updatedAt)}</div>
                </div>
                <div className="flex items-center gap-1">
                  <Toggle checked={k.active} onChange={(v) => run('t', async () => { await call('knowledge.save', { ...k, active: v }); void reload() })} />
                  <Button size="sm" variant="ghost" aria-label="Editar" onClick={() => setEdit({ id: k.id, name: k.name, description: k.description, content: k.content, active: k.active })}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Excluir"
                    onClick={async () => {
                      if (await confirm({ title: 'Excluir base', message: `Excluir “${k.name}”?`, danger: true, confirmLabel: 'Excluir' }))
                        run('d', async () => { await call('knowledge.delete', k.id); void reload() }, 'Base excluída.')
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty icon={<BookOpen />} title="Nenhuma base de conhecimento">
            Crie uma base com o perfil do seu grupo, público e assinatura.
          </Empty>
        )}
      </Card>
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? 'Editar base de conhecimento' : 'Nova base de conhecimento'}
        wide
        footer={
          <>
            <Button onClick={() => setEdit(null)}>Cancelar</Button>
            <Button variant="primary" loading={busy === 'sv'} disabled={!edit?.name.trim()} onClick={() => run('sv', async () => { await call('knowledge.save', edit); setEdit(null); void reload() }, 'Base salva.')}>
              Salvar
            </Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-3">
            <Field label="Nome *">
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Ex.: Grupo Jornada Ofertas" />
            </Field>
            <Field label="Descrição">
              <Input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} placeholder="Para que serve esta base" />
            </Field>
            <Field label="Conteúdo" hint={`${edit.content.length.toLocaleString('pt-BR')} caracteres`}>
              <Textarea
                rows={14}
                value={edit.content}
                maxLength={50000}
                onChange={(e) => setEdit({ ...edit, content: e.target.value })}
                placeholder={`Exemplo:
Público: mulheres de 25 a 45 anos, interessadas em beleza, casa e moda.
O grupo se chama Jornada Ofertas e tem tom acolhedor.
Evitamos produtos de marcas famosas sem autorização.
Assinatura: 💚 Jornada Ofertas`}
              />
            </Field>
            <Toggle checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label="Ativa (enviada à IA)" />
          </div>
        )}
      </Modal>
    </>
  )
}

function ForbiddenTab({ settings, onSaved }: { settings: AppSettings; onSaved: () => void }) {
  const [forbidden, setForbidden] = useState(listToText(settings.copyAgent.forbiddenTerms))
  const [blocked, setBlocked] = useState(listToText(settings.blockedTerms))
  const { run, busy } = useAction()
  const save = () =>
    run('s', async () => {
      await call('settings.update', { copyAgent: { ...settings.copyAgent, forbiddenTerms: textToList(forbidden) }, blockedTerms: textToList(blocked) })
      onSaved()
    }, 'Listas salvas.')
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Palavras proibidas nas mensagens" subtitle="A IA é instruída a não usar e a resposta é descartada se contiver qualquer uma (uma por linha).">
        <Textarea rows={12} value={forbidden} onChange={(e) => setForbidden(e.target.value)} placeholder={'imperdível\núltima chance\ncorre\ngarantido'} />
      </Card>
      <Card title={<span className="flex items-center gap-2"><ShieldBan className="h-4 w-4" /> Marcas e termos bloqueados em produtos</span>} subtitle="Produtos cujo título contenha qualquer termo (uma por linha) nunca são escolhidos pelo AutoPilot.">
        <Textarea rows={12} value={blocked} onChange={(e) => setBlocked(e.target.value)} placeholder={"victoria's secret\npandora\nréplica\ninspirado"} />
        <p className="mt-2 text-xs text-muted">O bloqueio usa apenas o título. Imagens com logotipos de marcas não são detectadas automaticamente — evite também esses produtos manualmente (botão bloquear no card).</p>
      </Card>
      <div className="lg:col-span-2 flex justify-end">
        <Button variant="primary" loading={busy === 's'} onClick={save}>
          Salvar listas
        </Button>
      </div>
    </div>
  )
}

// ───────────────────────── Ferramentas ─────────────────────────
interface VideoStatus {
  providers: Array<{ id: string; name: string; available: boolean; summary: string; keyHelp: string[]; durations: number[] }>
  settings: AppSettings['video']
  hasGoogleKey: boolean
  generatedToday: number
}

export function ToolsPage() {
  const { data, reload } = useQuery<VideoStatus>('video.status')
  const [v, setV] = useState<AppSettings['video'] | null>(null)
  const [key, setKey] = useState('')
  const { run, busy } = useAction()
  useEffect(() => {
    if (data && !v) setV(data.settings)
  }, [data, v])
  if (!data || !v) return <Loading />
  const provider = data.providers.find((p) => p.id === v.provider)
  const save = () =>
    run('s', async () => {
      await call('settings.update', { video: { ...v, model: v.model.trim() } })
      if (v.provider === 'google_veo' && key.trim()) await call('video.setKey', { provider: 'google_veo', apiKey: key.trim() })
      setKey('')
      await reload()
    }, 'Ferramentas salvas.')
  return (
    <Page title="Ferramentas" subtitle="Recursos extras com provedores de IA. Tudo é opcional, usa a sua chave e gera custo na sua conta do provedor — o Zaion sempre pede confirmação antes.">
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={<span className="flex items-center gap-2"><Video className="h-4 w-4" /> Imagem do produto → vídeo curto</span>} className="lg:col-span-2">
          <div className="space-y-4">
            <Field label="Provedor de vídeo">
              <Select
                value={v.provider}
                onChange={(e) => setV({ ...v, provider: e.target.value as AppSettings['video']['provider'] })}
                options={[{ value: 'none', label: 'Nenhum' }, ...data.providers.map((p) => ({ value: p.id, label: p.available ? p.name : `${p.name} — em breve` }))]}
              />
            </Field>
            {provider && !provider.available && <Notice tone="info">{provider.summary}</Notice>}
            {v.provider === 'google_veo' && provider && (
              <>
                <Notice tone="info" title="Como obter a chave (Google Cloud)">
                  <ol className="mt-1 list-decimal space-y-1 pl-4">
                    {provider.keyHelp.map((h) => <li key={h}>{h}</li>)}
                  </ol>
                  <p className="mt-2">Atenção: chaves do Google AI Studio não geram vídeo — o Veo exige o Gemini Platform (Google Cloud).</p>
                </Notice>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="ID do modelo Veo" hint="Copie da página de modelos do Google Cloud (Veo)" className="col-span-2">
                    <Input value={v.model} onChange={(e) => setV({ ...v, model: e.target.value })} placeholder="ex.: veo-…" />
                  </Field>
                  <Field label="Duração" hint="Alguns modelos aceitam só 4, 6 ou 8 s">
                    <Select value={v.durationSeconds} onChange={(e) => setV({ ...v, durationSeconds: Number(e.target.value) })} options={provider.durations.map((d) => ({ value: d, label: `${d} segundos` }))} />
                  </Field>
                  <Field label="Formato">
                    <Select value={v.aspectRatio} onChange={(e) => setV({ ...v, aspectRatio: e.target.value as '9:16' | '16:9' })} options={[{ value: '9:16', label: 'Vertical 9:16 (Stories/Status)' }, { value: '16:9', label: 'Horizontal 16:9' }]} />
                  </Field>
                  <Field label="Instrução do vídeo" className="col-span-2" hint="Descreva o movimento. Evite pedir textos, preços ou logotipos no vídeo.">
                    <Textarea rows={4} value={v.prompt} onChange={(e) => setV({ ...v, prompt: e.target.value })} />
                  </Field>
                  <div className="col-span-2">
                    <Toggle checked={v.generateAudio} onChange={(x) => setV({ ...v, generateAudio: x })} label="Gerar áudio (pode aumentar o custo, se suportado pelo modelo)" />
                  </div>
                  <Field label="Chave de API do Google Cloud" className="col-span-2" hint="Criptografada pelo Windows. O campo é limpo após salvar.">
                    <div className="flex items-center gap-2">
                      <Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={data.hasGoogleKey ? 'Chave já salva — digite apenas para substituir' : 'Cole a chave aqui'} />
                      {data.hasGoogleKey ? <Badge tone="ok">Chave salva</Badge> : <Badge tone="warn">Sem chave</Badge>}
                    </div>
                  </Field>
                </div>
              </>
            )}
            <div className="flex items-center gap-3">
              <Button variant="primary" loading={busy === 's'} disabled={v.provider === 'google_veo' && !v.model.trim()} onClick={save}>
                Salvar
              </Button>
              {v.provider === 'google_veo' && !v.model.trim() && <span className="text-xs text-warn">Informe o ID do modelo.</span>}
            </div>
          </div>
        </Card>
        <Card title="Como usar">
          <ul className="space-y-2 text-sm text-muted">
            <li>• Gere o vídeo em <strong className="text-fg">Smart Copy</strong> (botão “Gerar vídeo”) ou abaixo.</li>
            <li>• Anexe o vídeo a uma publicação na <strong className="text-fg">Fila</strong>.</li>
            <li>• <strong className="text-fg">Telegram</strong>: o vídeo é enviado com a legenda automaticamente.</li>
            <li>• <strong className="text-fg">WhatsApp assistido</strong>: no horário, a mensagem é copiada e a pasta do vídeo é aberta para você arrastar ao grupo.</li>
            <li>• Custo: cobrado pelo Google por segundo de vídeo. Vídeos gerados hoje: <strong className="text-fg">{data.generatedToday}</strong>.</li>
          </ul>
        </Card>
      </div>
      <VideoGenerator ready={data.settings.provider !== 'none' && data.hasGoogleKey && !!data.settings.model} />
    </Page>
  )
}

/** Seletor de produto + geração + lista de vídeos. Reutilizado no Smart Copy. */
export function VideoGenerator({ ready, productId: fixedProductId }: { ready: boolean; productId?: number | null }) {
  const { data: products } = useQuery<Product[]>('products.list', { limit: 300 })
  const [pid, setPid] = useState<number | null>(fixedProductId ?? null)
  const pidUsed = fixedProductId ?? pid
  const { data: media, reload } = useQuery<Array<MediaAsset & { exists: boolean }>>('media.list', pidUsed ?? undefined)
  const { run, busy } = useAction()
  const { confirm } = useFeedback()
  const product = products?.find((p) => p.id === pidUsed)
  const generate = async () => {
    if (!pidUsed) return
    const ok = await confirm({
      title: 'Gerar vídeo',
      message: 'O vídeo será gerado pelo provedor configurado e cobrado na sua conta (por segundo de vídeo). A geração pode levar alguns minutos. Continuar?',
      confirmLabel: 'Gerar vídeo'
    })
    if (ok) await run('g', async () => { const r = await call<MediaAsset>('video.generate', { productId: pidUsed, confirm: true }); await reload(); return r }, 'Vídeo gerado.')
  }
  return (
    <Card title="Vídeos do produto" subtitle={ready ? 'Gere e reutilize vídeos dos produtos do catálogo.' : 'Configure provedor, modelo e chave em Ferramentas para gerar vídeos.'}>
      <div className="space-y-4">
        {fixedProductId === undefined && (
          <Field label="Produto">
            <Select value={pid ?? ''} onChange={(e) => setPid(e.target.value ? Number(e.target.value) : null)} options={[{ value: '', label: 'Selecione…' }, ...(products ?? []).map((p) => ({ value: p.id, label: p.title.slice(0, 90) }))]} />
          </Field>
        )}
        <div className="flex items-center gap-3">
          <Button icon={<Sparkles className="h-4 w-4" />} variant="primary" disabled={!ready || !pidUsed || !product?.imageUrl} loading={busy === 'g'} onClick={() => void generate()}>
            {busy === 'g' ? 'Gerando… (pode levar minutos)' : 'Gerar vídeo'}
          </Button>
          {product && !product.imageUrl && <span className="text-xs text-warn">Produto sem imagem.</span>}
        </div>
        {media && media.length > 0 ? (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {media.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs">{m.filePath.split(/[\\/]/).pop()}</div>
                  <div className="text-[11px] text-muted">{dt(m.createdAt)} · {m.durationSeconds}s · {m.aspectRatio} · {m.model}{!m.exists && ' · arquivo removido'}</div>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" icon={<Play className="h-3.5 w-3.5" />} disabled={!m.exists} onClick={() => run('o', () => call('media.open', m.id))}>Abrir</Button>
                  <Button size="sm" variant="ghost" icon={<FolderOpen className="h-3.5 w-3.5" />} disabled={!m.exists} onClick={() => run('f', () => call('media.showInFolder', m.id))}>Pasta</Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          pidUsed && <div className="text-sm text-muted">Nenhum vídeo gerado para este produto.</div>
        )}
      </div>
    </Card>
  )
}
