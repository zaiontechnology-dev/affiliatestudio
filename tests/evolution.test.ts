import { describe, expect, it } from 'vitest'
import { WhatsAppEvolutionProvider } from '../src/integrations/channels/whatsapp/evolution-provider'
import { setup } from './helpers'

/** Respostas simuladas no formato da Evolution API v2.3.8 (fixtures). Não substituem teste com servidor real. */
const creds = { baseUrl: 'https://evo.exemplo.com/', instance: 'zaion', apiKey: 'FIXTURE-KEY' }
const group = '120363012345678901@g.us'

function mock(handler: (url: string, init: RequestInit) => { status?: number; body: unknown } | Error) {
  const calls: Array<{ url: string; init: RequestInit }> = []
  const f = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init })
    const r = handler(url, init)
    if (r instanceof Error) throw r
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 })
  }
  return { f, calls }
}

describe('WhatsApp via Evolution API (fixtures)', () => {
  it('valida conexão (state open) e envia apikey no cabeçalho', async () => {
    const { f, calls } = mock(() => ({ body: { instance: { instanceName: 'zaion', state: 'open' } } }))
    const r = await new WhatsAppEvolutionProvider(f).testAccount(creds)
    expect(r.ok).toBe(true)
    expect(calls[0]!.url).toBe('https://evo.exemplo.com/instance/connectionState/zaion')
    expect((calls[0]!.init.headers as Record<string, string>).apikey).toBe('FIXTURE-KEY')
  })

  it('instância desconectada não é aceita', async () => {
    const { f } = mock(() => ({ body: { instance: { state: 'close' } } }))
    expect((await new WhatsAppEvolutionProvider(f).testAccount(creds)).message).toMatch(/QR Code/)
  })

  it('avisa quando o servidor não usa HTTPS', async () => {
    const { f } = mock(() => ({ body: { instance: { state: 'open' } } }))
    expect((await new WhatsAppEvolutionProvider(f).testAccount({ ...creds, baseUrl: 'http://1.2.3.4:8080' })).message).toMatch(/sem HTTPS/)
  })

  it('lista grupos', async () => {
    const { f, calls } = mock(() => ({ body: [{ id: group, subject: 'Achadinhos', size: 230, announce: true }, { id: '5511999999999@s.whatsapp.net', subject: 'x' }] }))
    const g = await new WhatsAppEvolutionProvider(f).listGroups(creds)
    expect(g).toEqual([{ id: group, subject: 'Achadinhos', size: 230, announce: true }])
    expect(calls[0]!.url).toContain('/group/fetchAllGroups/zaion?getParticipants=false')
  })

  it('envia imagem com legenda ao grupo', async () => {
    const { f, calls } = mock(() => ({ status: 201, body: { key: { id: 'ABC123' } } }))
    const r = await new WhatsAppEvolutionProvider(f).send(creds, group, { text: 'Oferta', imageUrl: 'https://img/a.jpg' })
    expect(r).toMatchObject({ outcome: 'sent', messageId: 'ABC123' })
    expect(calls[0]!.url).toContain('/message/sendMedia/zaion')
    expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({ number: group, mediatype: 'image', caption: 'Oferta' })
  })

  it('sem imagem envia texto com prévia do link', async () => {
    const { f, calls } = mock(() => ({ status: 201, body: { key: { id: 'T1' } } }))
    await new WhatsAppEvolutionProvider(f).send(creds, group, { text: 'Oferta https://s.shopee.com.br/x' })
    expect(calls[0]!.url).toContain('/message/sendText/zaion')
    expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({ number: group, linkPreview: true })
  })

  it('imagem rejeitada (400) → reenvia como texto', async () => {
    const { f, calls } = mock((url) => (url.includes('sendMedia') ? { status: 400, body: { response: { message: ['bad media'] } } } : { status: 201, body: { key: { id: 'T2' } } }))
    expect(await new WhatsAppEvolutionProvider(f).send(creds, group, { text: 'x', imageUrl: 'https://img/a.jpg' })).toMatchObject({ outcome: 'sent', messageId: 'T2' })
    expect(calls).toHaveLength(2)
  })

  it('erro 5xx ou timeout → status desconhecido (sem reenvio automático)', async () => {
    const a = mock(() => ({ status: 500, body: {} }))
    expect((await new WhatsAppEvolutionProvider(a.f).send(creds, group, { text: 'x' })).outcome).toBe('unknown')
    const b = mock(() => Object.assign(new Error('timeout'), { name: 'TimeoutError' }))
    expect((await new WhatsAppEvolutionProvider(b.f).send(creds, group, { text: 'x' })).outcome).toBe('unknown')
  })

  it('servidor inacessível (DNS) → reprocessável', async () => {
    const { f } = mock(() => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }))
    expect(await new WhatsAppEvolutionProvider(f).send(creds, group, { text: 'x' })).toMatchObject({ outcome: 'failed', retryable: true })
  })

  it('rejeita ID que não é grupo sem chamar a rede', async () => {
    const { f, calls } = mock(() => ({ body: {} }))
    expect((await new WhatsAppEvolutionProvider(f).send(creds, '5511999999999@s.whatsapp.net', { text: 'x' })).outcome).toBe('failed')
    expect(calls).toHaveLength(0)
  })
})

describe('Destinos Evolution', () => {
  it('canal Evolution existe no banco', () => {
    const env = setup()
    const id = env.repo.upsertChannelAccount('whatsapp_evolution', 'Evo', null)
    expect(env.repo.getChannelAccount(id).channelId).toBe('whatsapp_evolution')
  })
})
