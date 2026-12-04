import { GoogleGenAI } from '@google/genai'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isSafeHttpUrl } from '../core/urls'

/**
 * Ferramentas de vídeo: imagem do produto → vídeo curto.
 *
 * Provedor implementado: Google Veo via Gemini Platform (antigo Vertex AI) em "modo Express"
 * (chave de API do Google Cloud). Segundo o SDK oficial @google/genai 3.7.0, `generateVideos`
 * está disponível somente no Gemini Platform — chaves do Google AI Studio não funcionam para vídeo.
 *
 * Custo: cobrado pelo Google por segundo de vídeo gerado. O app sempre pede confirmação antes.
 */

export type VideoProviderId = 'google_veo'

export interface VideoProviderInfo {
  id: VideoProviderId | 'runway' | 'openai_sora'
  name: string
  available: boolean
  summary: string
  keyHelp: string[]
  durations: number[]
}

export const VIDEO_PROVIDERS: VideoProviderInfo[] = [
  {
    id: 'google_veo',
    name: 'Google Veo (Gemini Platform)',
    available: true,
    summary: 'Gera vídeo a partir da imagem do produto. Cobrança por segundo de vídeo na sua conta Google Cloud.',
    keyHelp: [
      'Acesse console.cloud.google.com e crie (ou escolha) um projeto com faturamento ativo.',
      'Ative a API "Vertex AI" / Gemini Platform no projeto.',
      'Crie uma chave de API do Google Cloud (modo Express) e copie.',
      'Informe o ID do modelo Veo exatamente como aparece na página de modelos do Google.'
    ],
    durations: [4, 5, 6, 8]
  },
  {
    id: 'runway',
    name: 'Runway',
    available: false,
    summary: 'Planejado. Ainda não implementado nesta versão.',
    keyHelp: [],
    durations: []
  },
  {
    id: 'openai_sora',
    name: 'OpenAI (vídeo)',
    available: false,
    summary: 'Planejado. Ainda não implementado nesta versão.',
    keyHelp: [],
    durations: []
  }
]

export interface VideoRequest {
  apiKey: string
  model: string
  imageUrl: string
  prompt: string
  durationSeconds: number
  aspectRatio: '9:16' | '16:9'
  generateAudio: boolean
  outDir: string
  fileBaseName: string
  /** Tempo máximo de espera (padrão 6 min). */
  timeoutMs?: number
  onProgress?: (msg: string) => void
}

export interface VideoResult {
  filePath: string
  sizeBytes: number
}

const MAX_IMAGE_BYTES = 20 * 1024 * 1024

/** Baixa a imagem do produto (somente https, somente imagem, até 20 MB). */
export async function downloadProductImage(url: string, fetchImpl: typeof fetch = fetch): Promise<{ bytes: Buffer; mimeType: string }> {
  if (!isSafeHttpUrl(url) || !url.startsWith('https://')) throw new Error('URL de imagem inválida (apenas https).')
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`Não foi possível baixar a imagem do produto (HTTP ${res.status}).`)
  const mimeType = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase()
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) throw new Error(`Formato de imagem não suportado: ${mimeType || 'desconhecido'}.`)
  const bytes = Buffer.from(await res.arrayBuffer())
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('Imagem maior que 20 MB.')
  return { bytes, mimeType }
}

function friendlyGoogleError(e: unknown): Error {
  const msg = String((e as Error)?.message ?? e)
  if (/API key not valid|API_KEY_INVALID|401|UNAUTHENTICATED/i.test(msg)) return new Error('Google recusou a chave de API. Use uma chave do Google Cloud (Gemini Platform / Vertex AI), não do AI Studio.', { cause: e })
  if (/PERMISSION_DENIED|403|billing/i.test(msg)) return new Error('Sem permissão: verifique se o faturamento e a API Vertex AI estão ativos no projeto Google Cloud.', { cause: e })
  if (/NOT_FOUND|404|not found/i.test(msg)) return new Error('Modelo de vídeo não encontrado. Confira o ID do modelo Veo na página de modelos do Google.', { cause: e })
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) return new Error('Limite/cota do Google atingido. Tente mais tarde.', { cause: e })
  if (/INVALID_ARGUMENT|400/i.test(msg)) return new Error(`O Google rejeitou os parâmetros (duração/proporção podem não ser suportados por este modelo): ${msg.slice(0, 300)}`, { cause: e })
  return new Error(`Falha no Google Veo: ${msg.slice(0, 300)}`, { cause: e })
}

export async function generateVideoGoogleVeo(req: VideoRequest, deps: { fetchImpl?: typeof fetch; client?: GoogleGenAI; sleep?: (ms: number) => Promise<void> } = {}): Promise<VideoResult> {
  if (!req.apiKey) throw new Error('Chave do Google Cloud não configurada.')
  if (!req.model.trim()) throw new Error('Informe o ID do modelo Veo nas Ferramentas.')
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const image = await downloadProductImage(req.imageUrl, deps.fetchImpl)
  const ai = deps.client ?? new GoogleGenAI({ vertexai: true, apiKey: req.apiKey })
  req.onProgress?.('Enviando imagem ao Google Veo…')
  let operation
  try {
    operation = await ai.models.generateVideos({
      model: req.model.trim(),
      source: { prompt: req.prompt, image: { imageBytes: image.bytes.toString('base64'), mimeType: image.mimeType } },
      config: { numberOfVideos: 1, durationSeconds: req.durationSeconds, aspectRatio: req.aspectRatio, generateAudio: req.generateAudio }
    })
  } catch (e) {
    throw friendlyGoogleError(e)
  }
  const deadline = Date.now() + (req.timeoutMs ?? 6 * 60_000)
  while (!operation.done) {
    if (Date.now() > deadline) throw new Error('O Google demorou demais para gerar o vídeo. Tente novamente mais tarde.')
    req.onProgress?.('Gerando vídeo… (pode levar alguns minutos)')
    await sleep(10_000)
    try {
      operation = await ai.operations.getVideosOperation({ operation })
    } catch (e) {
      throw friendlyGoogleError(e)
    }
  }
  if (operation.error) throw friendlyGoogleError(new Error(JSON.stringify(operation.error)))
  const resp = operation.response
  const video = resp?.generatedVideos?.[0]?.video
  if (!video?.videoBytes) {
    if (resp?.raiMediaFilteredCount)
      throw new Error(`O Google bloqueou o vídeo pelos filtros de segurança${resp.raiMediaFilteredReasons?.length ? `: ${resp.raiMediaFilteredReasons.join('; ')}` : ''}.`)
    throw new Error('O Google não retornou o vídeo gerado.')
  }
  mkdirSync(req.outDir, { recursive: true })
  const filePath = join(req.outDir, `${req.fileBaseName.replace(/[^a-zA-Z0-9._-]/g, '_')}.mp4`)
  const bytes = Buffer.from(video.videoBytes, 'base64')
  writeFileSync(filePath, bytes)
  return { filePath, sizeBytes: bytes.length }
}
