# CHANGELOG

## 1.0.5 — 2026-12-04
### Corrigido
- **Garimpo e AutoPilot: categoria agora busca de verdade.** Antes, sem palavra-chave, a categoria só etiquetava os mais vendidos gerais (ex.: roupas marcadas como “Saúde e bem-estar”). Agora a busca usa termos reais da categoria (ex.: vitamina, massageador, suplemento).
- Categorias de produtos da Shopee etiquetados incorretamente são limpas na atualização (migration v3); novas buscas reetiquetam corretamente.
- Filtros numéricos aceitam vírgula (ex.: avaliação 4,5).
- Com filtros ativos, o Garimpo carrega até 3 páginas automaticamente para encontrar mais produtos que atendam.
- Favoritar/bloquear no Garimpo não refaz mais a busca.

## 1.0.4 — 2026-12-04
### Adicionado
- **WhatsApp via Evolution API** (não oficial, servidor do proprietário em VPS): publicação automática nos grupos comuns; teste de conexão (instância conectada), “Buscar meus grupos”, verificação do grupo, envio de imagem/vídeo/texto; aceite de risco obrigatório e registrado em auditoria; intervalo mínimo de 10 min por grupo. Rotas conferidas no código da Evolution API v2.3.8.
### Decisão registrada
- O prompt original vetava meios não oficiais para o WhatsApp. Em 2026-12-04 o proprietário optou pela Evolution API ciente do risco de banimento do número (a Groups API oficial limita grupos a 8 participantes, inviável para ofertas).

## 1.0.3 — 2026-12-04
### Adicionado
- **Agente de Copy** (Automação → Agente de Copy): *Comportamento* (instruções de estilo), *Conhecimento* (bases editáveis com nome, descrição e conteúdo, ativar/desativar; teto de 12.000 caracteres enviados à IA) e *Proibido e bloqueios* (palavras proibidas nas mensagens e termos/marcas bloqueados em produtos).
- IA opcional também no **AutoPilot** (com fallback automático para o template quando a resposta é rejeitada).
- **Ferramentas** (Sistema → Ferramentas): imagem do produto → vídeo curto com **Google Veo** (Gemini Platform/Vertex AI, modo Express com chave do Google Cloud). Duração 4–8 s, vertical 9:16 ou horizontal 16:9, confirmação de custo antes de gerar. Runway e vídeo da OpenAI listados como “em breve”.
- Vídeo anexável a publicações na Fila; Telegram envia o vídeo com legenda (sendVideo); WhatsApp assistido abre a pasta do vídeo no horário.
- Migration v2: `knowledge_bases`, `media_assets`, `publication_queue.media_asset_id`.
### Corrigido
- Tela Configurações não sobrescreve agente, bloqueios e vídeo.

## 1.0.2 — 2026-12-04
### Corrigido
- Inteligência artificial: um único botão **Salvar** grava provedor, modelo e chave; indicador "Chave salva" e linha "Ativo agora" mostram o que está em uso (antes, salvar só a chave deixava a IA desativada).
- Salvar a tela Configurações não sobrescreve mais a configuração de IA com valores antigos.
### Alterado
- Modelo padrão da Anthropic passa a ser `claude-haiku-5-5` (mais barato; suficiente para anúncios curtos).

## 1.0.1 — 2026-12-03
### Corrigido
- Shopee: erro transitório 10000 ("System Error") agora é repetido automaticamente (até 3 tentativas) e, se persistir, a mensagem explica o que verificar no portal.

## 1.0.0 — 2026-11-24 (em desenvolvimento, não publicada)
### Adicionado
- Fundação Electron 45 + React 19 + TypeScript + Tailwind 4 + SQLite (`node:sqlite`) com migrations.
- Cofre de credenciais (safeStorage/DPAPI) e redação de segredos.
- Conector Shopee Affiliate Open API (busca, detalhes, link curto, conversões) com interface padronizada de conectores.
- Registro de marketplaces com capacidades explícitas (ML, SHEIN, Amazon, AliExpress, Magalu, Temu como pendentes; CSV/manual).
- Provedores de distribuição: Telegram Bot API, WhatsApp modo assistido, WhatsApp Cloud API (Groups API).
- Zaion Offer Score com pesos editáveis, redistribuição e confiança.
- Zaion Smart Copy (templates, omissão de campos vazios, identificação publicitária obrigatória, pré-visualização WhatsApp/Telegram).
- Zaion AutoPilot: campanhas (manual/semi/auto), fila persistente idempotente, controle de repetição, janelas e limites por destino, retry com backoff, status desconhecido, recuperação após reinício.
- Zaion Price Radar (histórico real, quedas, favoritos), Zaion Analytics, exportação CSV, comissões.
- IA opcional (Ollama/OpenAI/Anthropic) com validação de saída.
- Interface com 28 telas, tema escuro/claro, bandeja, instância única, autostart opcional, prevenção opcional de suspensão.
- Backup diário/semanal/manual com verificação de integridade e SHA-256; restauração segura.
- Identidade visual (logo “Z”, ícones, imagens do instalador).
- 81 testes automatizados; documentação completa.
