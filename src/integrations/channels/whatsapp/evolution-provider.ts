import { readFileSync, statSync } from 'node:fs'
import type { DistributionProvider, DestinationCheck, FetchLike, OutgoingMessage, ProviderInfo, SendResult } from '../types'
import { isPreConnectError } from '../types'
import { isSafeHttpUrl } from '../../../core/urls'

/**
 * WhatsApp via Evolution API (https://github.com/EvolutionAPI/evolution-api) — servidor hospedado pelo usuário.
 *
 * ⚠️ NÃO OFICIAL: a Evolution conecta o número via protocolo do WhatsApp Web (Baileys). Isso viola os termos
 * do WhatsApp e pode levar ao banimento do número. Integração adicionada por decisão explícita do proprietário
 * (2026-12-04), com aceite de risco obrigatório no app. Não há nenhuma técnica de evasão de antispam:
 * envio simples, respeitando intervalos, janelas e limites diários configurados.
 *
 * Rotas conferidas no código-fonte da Evolution API v2.3.8:
 *   GET  /instance/connectionState/{instance}
 *   GET  /group/fetchAllGroups/{instance}?getParticipants=false
 *   GET  /group/findGroupInfos/{instance}?groupJid=...
 *   POST /message/sendText/{instance}   { number, text, linkPreview }
 *   POST /message/sendMedia/{instance}  { number, mediatype, media (url|base64), caption, mimetype?, fileName? }
 * Autenticação: cabeçalho `apikey`.
 */
export const WHATSAPP_EVOLUTION_INFO: ProviderInfo = {
  id: 'whatsapp_evolution',
  name: 'WhatsApp (Evolution API — não oficial)',
  official: false,
  automatic: true,
  summary:
    'Publica automaticamente nos seus grupos comuns do WhatsApp através de um servidor Evolution API seu (VPS). Não oficial: o número pode ser banido pelo WhatsApp.',
  requirements: [
    'Servidor Evolution API v2 rodando (VPS), de preferência com HTTPS.',
    'Uma instância criada e conectada pelo QR Code com um número dedicado (não use seu número principal).',
    'URL do servidor, nome da instância e a API key (global ou da instância).',
    'Seu número precisa participar dos grupos e ter permissão de enviar (admin, se o grupo for “somente administradores”).'
  ],
  credentialFields: [
    { key: 'baseUrl', label: 'URL do servidor Evolution', secret: false, placeholder: 'https://evolution.seudominio.com.br' },
    { key: 'instance', label: 'Nome da instância', secret: false, placeholder: 'zaion' },
    { key: 'apiKey', label: 'API key', secret: true }
  ]
}

const CAPTION_LIMIT = 1024
const GROUP_JID = /^\d{10,30}(-\d+)?@g\.us$/

interface EvolutionCreds {
  base: string
  instance: string
  apiKey: string
}

export interface EvolutionGroup {
  id: string
  subject: string
  size: number | null
  announce: boolean | null
}

export class WhatsAppEvolutionProvider implements DistributionProvider {
  readonly info = WHATSAPP_EVOLUTION_INFO

  constructor(private readonly fetchImpl: FetchLike = fetch) {}

  private creds(c: Record<string, string>): EvolutionCreds {
    const base = (c.baseUrl ?? '').trim().replace(/\/+$/, '')
    if (!isSafeHttpUrl(base)) throw new Error('URL do servidor Evolution inválida.')
    const instance = (c.instance ?? '').trim()
    if (!/^[\w.-]{1,80}$/.test(instance)) throw new Error('Nome da instância inválido.')
    const apiKey = (c.apiKey ?? '').trim()
    if (!apiKey) throw new Error('API key não informada.')
    return { base, instance: encodeURIComponent(instance), apiKey }
  }

  private async get<T>(c: EvolutionCreds, path: string): Promise<{ status: number; body: T }> {
    const res = await this.fetchImpl(`${c.base}${path}`, { headers: { apikey: c.apiKey }, signal: AbortSignal.timeout(20_000) })
    const body = (await res.json().catch(() => ({}))) as T
    return { status: res.status, body }
  }

  async testAccount(creds: Record<string, string>) {
    try {
      const c = this.creds(creds)
      const r = await this.get<{ instance?: { state?: string } }>(c, `/instance/connectionState/${c.instance}`)
      if (r.status === 401 || r.status === 403) return { ok: false, message: 'Evolution recusou a API key.' }
      if (r.status === 404) return { ok: false, message: 'Instância não encontrada no servidor Evolution.' }
      const state = r.body.instance?.state
      if (state !== 'open')
        return { ok: false, message: `Instância encontrada, mas o WhatsApp não está conectado (estado: ${state ?? 'desconhecido'}). Conecte pelo QR Code no painel da Evolution.` }
      const warn = c.base.startsWith('http://') ? ' Atenção: conexão sem HTTPS — a API key trafega sem criptografia.' : ''
      return { ok: true, message: `WhatsApp conectado via Evolution API.${warn}`, meta: { state, insecure: c.base.startsWith('http://') } }
    } catch (e) {
      return { ok: false, message: `Falha ao contatar o servidor Evolution: ${(e as Error).message}` }
    }
  }

  async listGroups(creds: Record<string, string>): Promise<EvolutionGroup[]> {
    const c = this.creds(creds)
    const r = await this.get<Array<{ id?: string; subject?: string; size?: number; announce?: boolean }> | { message?: unknown }>(
      c,
      `/group/fetchAllGroups/${c.instance}?getParticipants=false`
    )
    if (r.status >= 400 || !Array.isArray(r.body)) throw new Error(`Evolution não retornou os grupos (HTTP ${r.status}).`)
    return r.body
      .filter((g) => typeof g.id === 'string' && g.id.endsWith('@g.us'))
      .map((g) => ({ id: g.id!, subject: (g.subject ?? '').slice(0, 120) || g.id!, size: g.size ?? null, announce: g.announce ?? null }))
      .sort((a, b) => a.subject.localeCompare(b.subject))
  }

  async checkDestination(creds: Record<string, string>, externalId: string): Promise<DestinationCheck> {
    if (!GROUP_JID.test(externalId)) return { ok: false, canPost: false, message: 'ID de grupo inválido. Use “Buscar meus grupos” para escolher.' }
    try {
      const c = this.creds(creds)
      const r = await this.get<{ id?: string; subject?: string; announce?: boolean; size?: number }>(
        c,
        `/group/findGroupInfos/${c.instance}?groupJid=${encodeURIComponent(externalId)}`
      )
      if (r.status >= 400 || !r.body.id) return { ok: false, canPost: false, message: 'Grupo não encontrado para este número (ele participa do grupo?).' }
      return {
        ok: true,
        title: r.body.subject,
        type: 'group',
        canPost: true,
        message: r.body.announce
          ? 'Grupo encontrado. Ele é “somente administradores”: o número conectado precisa ser admin para publicar.'
          : 'Grupo encontrado e acessível pelo número conectado.',
        permissions: { announce: r.body.announce ?? null, size: r.body.size ?? null }
      }
    } catch (e) {
      return { ok: false, canPost: false, message: `Falha na verificação: ${(e as Error).message}` }
    }
  }

  async send(creds: Record<string, string>, externalId: string, msg: OutgoingMessage): Promise<SendResult> {
    let c: EvolutionCreds
    try {
      c = this.creds(creds)
    } catch (e) {
      return { outcome: 'failed', retryable: false, error: (e as Error).message }
    }
    if (!GROUP_JID.test(externalId)) return { outcome: 'failed', retryable: false, error: 'ID de grupo inválido.' }

    let path: string
    let body: Record<string, unknown>
    let videoOk = false
    if (msg.videoPath && msg.text.length <= CAPTION_LIMIT) {
      try {
        videoOk = statSync(msg.videoPath).size <= 16 * 1024 * 1024
      } catch {
        videoOk = false
      }
    }
    if (videoOk) {
      path = `/message/sendMedia/${c.instance}`
      body = { number: externalId, mediatype: 'video', mimetype: 'video/mp4', fileName: 'oferta.mp4', media: readFileSync(msg.videoPath!).toString('base64'), caption: msg.text }
    } else if (msg.imageUrl && isSafeHttpUrl(msg.imageUrl) && msg.text.length <= CAPTION_LIMIT) {
      path = `/message/sendMedia/${c.instance}`
      body = { number: externalId, mediatype: 'image', media: msg.imageUrl, caption: msg.text }
    } else {
      path = `/message/sendText/${c.instance}`
      body = { number: externalId, text: msg.text, linkPreview: true }
    }

    let res: Response
    try {
      res = await this.fetchImpl(`${c.base}${path}`, {
        method: 'POST',
        headers: { apikey: c.apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60_000)
      })
    } catch (e) {
      if (isPreConnectError(e)) return { outcome: 'failed', retryable: true, error: `Servidor Evolution inacessível: ${(e as Error).message}` }
      return { outcome: 'unknown', retryable: false, error: `Resposta não recebida da Evolution: ${(e as Error).message}` }
    }
    const resp = (await res.json().catch(() => ({}))) as { key?: { id?: string }; response?: { message?: unknown }; message?: unknown }
    if (res.ok && resp.key?.id) return { outcome: 'sent', retryable: false, messageId: resp.key.id }
    const detail = JSON.stringify(resp.response?.message ?? resp.message ?? '').slice(0, 200)
    if (res.status === 401 || res.status === 403) return { outcome: 'failed', retryable: false, error: 'Evolution recusou a API key.' }
    if (res.status === 404) return { outcome: 'failed', retryable: false, error: `Evolution: instância ou grupo não encontrado ${detail}` }
    if (res.status === 400) {
      // Imagem rejeitada: tenta como texto (nada foi entregue).
      if (path.includes('sendMedia') && !videoOk) return this.send(creds, externalId, { text: msg.text, imageUrl: null, videoPath: null })
      return { outcome: 'failed', retryable: false, error: `Evolution rejeitou a mensagem: ${detail}` }
    }
    if (res.status === 429) return { outcome: 'failed', retryable: true, error: 'Evolution/WhatsApp limitou o envio.', retryAfterMs: 120_000 }
    // 5xx ou 2xx sem id: o WhatsApp pode ter recebido — não reenviar automaticamente.
    return { outcome: 'unknown', retryable: false, error: `Resposta inesperada da Evolution (HTTP ${res.status}) ${detail}` }
  }
}
