import { describe, expect, it } from 'vitest'
import { Autopilot } from '../src/automation/autopilot'
import { ConnectorRegistry } from '../src/integrations/marketplaces/registry'
import { ShopeeConnector, SHOPEE_INFO } from '../src/integrations/marketplaces/shopee/shopee-connector'
import { CATEGORY_SEARCH_TERMS } from '../src/shared/brand'
import { baseCampaign, setup } from './helpers'
import type { SearchQuery } from '../src/integrations/marketplaces/types'

class FakeShopee extends ShopeeConnector {
  readonly info = SHOPEE_INFO
  queries: SearchQuery[] = []
  async searchProducts(_c: Record<string, string>, q: SearchQuery) {
    this.queries.push(q)
    return { items: [{ marketplaceId: 'shopee' as const, externalId: `1.${this.queries.length}`, title: `Item ${q.keyword}`, url: 'https://shopee.com.br/product/1/2', priceCents: 1000, dataSource: 'fixture' as const }], hasNextPage: false }
  }
}

describe('Busca por categoria (sem palavra-chave)', () => {
  it('AutoPilot busca pelos termos reais da categoria e etiqueta corretamente', async () => {
    const env = setup()
    env.secrets.set('mk:shopee', { appId: '123456', secret: 's' })
    const acc = env.repo.upsertAccount('shopee', 'Conta', 'mk:shopee')
    env.repo.setAccountStatus(acc, 'connected')
    const fake = new FakeShopee()
    const ap = new Autopilot({ repo: env.repo, secrets: env.secrets, connectors: new ConnectorRegistry({ shopee: fake }), providers: {} as never, now: () => new Date('2026-11-24T15:00:00Z') })
    const cid = env.repo.saveCampaign(baseCampaign([env.destId], { categories: ['Saúde e bem-estar'], keywords: [] }))
    await ap.discover(env.repo.getCampaign(cid)!)
    expect(fake.queries.map((q) => q.keyword)).toEqual(CATEGORY_SEARCH_TERMS['Saúde e bem-estar']!.slice(0, 2))
    expect(env.repo.listProducts().every((p) => p.category === 'Saúde e bem-estar')).toBe(true)
  })

  it('sem categoria e sem palavra-chave: não etiqueta categoria', async () => {
    const env = setup()
    env.secrets.set('mk:shopee', { appId: '123456', secret: 's' })
    env.repo.upsertAccount('shopee', 'Conta', 'mk:shopee')
    const fake = new FakeShopee()
    const ap = new Autopilot({ repo: env.repo, secrets: env.secrets, connectors: new ConnectorRegistry({ shopee: fake }), providers: {} as never })
    const cid = env.repo.saveCampaign(baseCampaign([env.destId], { categories: [], keywords: [] }))
    await ap.discover(env.repo.getCampaign(cid)!)
    expect(fake.queries[0]!.keyword).toBeUndefined()
    expect(env.repo.listProducts()[0]!.category).toBeNull()
  })
})
