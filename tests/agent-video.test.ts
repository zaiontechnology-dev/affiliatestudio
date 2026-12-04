import { describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildSystemPrompt, validateAiOutput, type AiFacts } from '../src/intelligence/ai-copy'
import { generateVideoGoogleVeo, downloadProductImage } from '../src/intelligence/video'
import { TelegramProvider } from '../src/integrations/channels/telegram/telegram-provider'
import { baseCampaign, fixtureProduct, setup } from './helpers'

const facts: AiFacts = {
  produto: 'Garrafa térmica', marketplace: 'Shopee', preco_atual: 'R$ 39,90', preco_anterior: null, desconto: null, cupom: null,
  avaliacao: null, frete: null, link_afiliado: 'https://s.shopee.com.br/x1', identificacao_publicitaria: '#publi'
}

describe('Agente de Copy', () => {
  it('prompt: regras fixas primeiro, depois comportamento, conhecimento e proibidos', () => {
    const p = buildSystemPrompt({ behavior: 'Tom animado', knowledge: [{ name: 'Grupo', content: 'Público feminino' }], forbiddenTerms: ['imperdível'] })
    expect(p.indexOf('Use EXCLUSIVAMENTE')).toBeLessThan(p.indexOf('Tom animado'))
    expect(p).toContain('Público feminino')
    expect(p).toContain('Nunca use: imperdível')
    expect(p).toMatch(/Não use valores/)
  })
  it('conhecimento é limitado ao teto de caracteres', () => {
    const p = buildSystemPrompt({ behavior: '', knowledge: [{ name: 'A', content: 'x'.repeat(20_000) }], forbiddenTerms: [] })
    expect(p.length).toBeLessThan(14_000)
  })
  it('sem perfil o prompt continua igual ao padrão', () => {
    expect(buildSystemPrompt()).not.toContain('Comportamento definido')
  })
  it('resposta com termo proibido é rejeitada', () => {
    const t = `Garrafa IMPERDÍVEL por R$ 39,90 ${facts.link_afiliado}\n#publi`
    expect(validateAiOutput(t, facts, ['imperdível']).join()).toMatch(/proibido/)
    expect(validateAiOutput(t, facts, [])).toEqual([])
  })
})

describe('Termos bloqueados em produtos', () => {
  it('AutoPilot nunca escolhe produto com marca bloqueada no título', async () => {
    const env = setup()
    const pid = env.repo.upsertProduct(fixtureProduct({ title: "Kit Body Splash Victoria's Secret" }), '2026-11-24T14:59:00.000Z')
    env.repo.saveAffiliateLink({ productId: pid, marketplaceId: 'shopee', accountId: null, originalUrl: 'u', affiliateUrl: 'https://s.shopee.com.br/x', subIds: [], status: 'unverified', generatedBy: 'manual' })
    env.repo.updateSettings({ blockedTerms: ["victoria's secret"] })
    const cid = env.repo.saveCampaign(baseCampaign([env.destId]))
    const r = await env.autopilot.runCampaign(env.repo.getCampaign(cid)!)
    expect(r.status).toBe('no_offer')
    env.repo.updateSettings({ blockedTerms: [] })
    expect((await env.autopilot.runCampaign(env.repo.getCampaign(cid)!, { force: true })).status).toBe('enqueued')
  })
  it('IA ligada no AutoPilot sem chave → usa o template (não bloqueia a publicação)', async () => {
    const env = setup()
    const pid = env.repo.upsertProduct(fixtureProduct(), '2026-11-24T14:59:00.000Z')
    env.repo.saveAffiliateLink({ productId: pid, marketplaceId: 'shopee', accountId: null, originalUrl: 'u', affiliateUrl: 'https://s.shopee.com.br/x', subIds: [], status: 'unverified', generatedBy: 'manual' })
    const s = env.repo.getSettings()
    env.repo.updateSettings({ ai: { ...s.ai, provider: 'openai', model: 'm' }, copyAgent: { ...s.copyAgent, useAiInAutopilot: true } })
    const cid = env.repo.saveCampaign(baseCampaign([env.destId]))
    expect((await env.autopilot.runCampaign(env.repo.getCampaign(cid)!)).status).toBe('enqueued')
    expect(env.repo.listQueue()[0]!.messageText).toContain('ACHADINHO')
  })
  it('configurações aninhadas antigas recebem os novos campos padrão', () => {
    const env = setup()
    env.db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('video', '{\"provider\":\"google_veo\"}')").run()
    const v = env.repo.getSettings().video
    expect(v.provider).toBe('google_veo')
    expect(v.durationSeconds).toBe(6)
  })
})

describe('Vídeo (Google Veo, fixtures)', () => {
  const png = Buffer.from('89504e470d0a1a0a', 'hex')
  const imgFetch = (async () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } })) as typeof fetch

  it('baixa imagem só por https e só formatos de imagem', async () => {
    await expect(downloadProductImage('http://x.com/a.png', imgFetch)).rejects.toThrow(/https/)
    const html = (async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })) as typeof fetch
    await expect(downloadProductImage('https://x.com/a', html)).rejects.toThrow(/não suportado/)
    expect((await downloadProductImage('https://x.com/a.png', imgFetch)).mimeType).toBe('image/png')
  })

  it('gera, acompanha a operação e salva o MP4', async () => {
    const calls: unknown[] = []
    let polls = 0
    const client = {
      models: { generateVideos: async (p: unknown) => { calls.push(p); return { name: 'op1', done: false } } },
      operations: { getVideosOperation: async () => (++polls < 2 ? { name: 'op1', done: false } : { name: 'op1', done: true, response: { generatedVideos: [{ video: { videoBytes: Buffer.from('MP4DATA').toString('base64') } }] } }) }
    }
    const out = mkdtempSync(join(tmpdir(), 'zaion-vid-'))
    const r = await generateVideoGoogleVeo(
      { apiKey: 'k', model: 'veo-x', imageUrl: 'https://x.com/a.png', prompt: 'p', durationSeconds: 6, aspectRatio: '9:16', generateAudio: false, outDir: out, fileBaseName: 'produto 1' },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { fetchImpl: imgFetch, client: client as any, sleep: async () => {} }
    )
    expect(readFileSync(r.filePath, 'utf8')).toBe('MP4DATA')
    expect(r.filePath.endsWith('produto_1.mp4')).toBe(true)
    expect(JSON.stringify(calls[0])).toContain('"durationSeconds":6')
    expect(JSON.stringify(calls[0])).toContain('"aspectRatio":"9:16"')
  })

  it('vídeo bloqueado pelos filtros do Google gera erro explicativo', async () => {
    const client = {
      models: { generateVideos: async () => ({ done: true, response: { raiMediaFilteredCount: 1, raiMediaFilteredReasons: ['marca'] } }) },
      operations: { getVideosOperation: async () => ({}) }
    }
    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      generateVideoGoogleVeo({ apiKey: 'k', model: 'veo-x', imageUrl: 'https://x.com/a.png', prompt: 'p', durationSeconds: 6, aspectRatio: '9:16', generateAudio: false, outDir: tmpdir(), fileBaseName: 'b' }, { fetchImpl: imgFetch, client: client as any, sleep: async () => {} })
    ).rejects.toThrow(/filtros de segurança/)
  })

  it('exige chave e modelo', async () => {
    await expect(generateVideoGoogleVeo({ apiKey: '', model: 'm', imageUrl: 'https://x', prompt: 'p', durationSeconds: 6, aspectRatio: '9:16', generateAudio: false, outDir: tmpdir(), fileBaseName: 'b' })).rejects.toThrow(/Chave/)
    await expect(generateVideoGoogleVeo({ apiKey: 'k', model: ' ', imageUrl: 'https://x', prompt: 'p', durationSeconds: 6, aspectRatio: '9:16', generateAudio: false, outDir: tmpdir(), fileBaseName: 'b' })).rejects.toThrow(/modelo/)
  })
})

describe('Telegram com vídeo anexado', () => {
  it('envia sendVideo por upload multipart e cai para foto se o Telegram rejeitar', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'zaion-tg-'))
    const file = join(dir, 'v.mp4')
    writeFileSync(file, 'MP4')
    const urls: string[] = []
    let first = true
    const f = (async (url: string, init?: RequestInit) => {
      urls.push(url)
      if (url.endsWith('/sendVideo')) {
        expect(init?.body).toBeInstanceOf(FormData)
        if (first) { first = false; return new Response(JSON.stringify({ ok: true, result: { message_id: 7 } })) }
        return new Response(JSON.stringify({ ok: false, error_code: 400, description: 'bad video' }))
      }
      return new Response(JSON.stringify({ ok: true, result: { message_id: 8 } }))
    }) as typeof fetch
    const tg = new TelegramProvider(f)
    const token = { token: '123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }
    expect(await tg.send(token, '@c', { text: 'oi', imageUrl: 'https://img/a.jpg', videoPath: file })).toMatchObject({ outcome: 'sent', messageId: '7' })
    expect(await tg.send(token, '@c', { text: 'oi', imageUrl: 'https://img/a.jpg', videoPath: file })).toMatchObject({ outcome: 'sent', messageId: '8' })
    expect(urls.at(-1)).toContain('/sendPhoto')
    expect(existsSync(file)).toBe(true)
  })
})
