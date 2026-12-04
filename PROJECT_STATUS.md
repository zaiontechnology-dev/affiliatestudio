# PROJECT_STATUS — Zaion Affiliate Studio 1.0.0

Atualizado: 2026-11-24 · Sessão 1 (Claude Code, container Linux na nuvem)

Legenda: **Validado** (testado em condição real) · **Testado** (testes automatizados/fixtures) · **Implementado** · **Dependente de credenciais** · **Bloqueado** · **Indisponível por restrição externa** · **Pendente**

## ⚠️ Contexto desta sessão
- O desenvolvimento ocorreu em um **container Linux na nuvem**, não no computador Windows do proprietário (nenhuma máquina foi conectada via Remote Control).
  Por isso: diagnóstico do hardware real, instalação e teste no Windows **não foram feitos**.
- O container é efêmero: o código está em `/home/user/zaion-affiliate-studio` com commits **locais**. Precisa ser copiado/publicado antes do fim da sessão (aguardando autorização do proprietário).
- Nenhuma credencial real foi fornecida → integrações reais **não validadas**.

## Critérios de aceitação (seção 32)
| # | Critério | Status | Evidência / observação |
|---|---|---|---|
| 1 | Abertura normal no Windows | **Validado** | 2026-11-24: instalado pelo proprietário no PC Windows; Dashboard abriu, ícone na barra de tarefas, ciclo do motor ativo (captura de tela enviada pelo proprietário). |
| 2 | Persistência das configurações | Testado | `tests/database.test.ts`; E2E no app real |
| 3 | Banco local funcional | Testado | migrations, integridade, transações, E2E |
| 4 | Credenciais seguras | Implementado / Testado (lógica) | safeStorage/DPAPI; recusa texto puro. DPAPI real só no Windows. |
| 5 | Integração real com 1 marketplace | **Validado (autenticação)** | 2026-12-03: v1.0.1 no PC do proprietário — Shopee Affiliate Open API conectada ("Conexão … validada"). Primeira tentativa (v1.0.0) retornou 10000 System Error; a repetição automática da v1.0.1 resolveu. |
| 6 | Busca de produtos reais | **Validado** | 2026-12-03: Garimpo retornou 30 produtos reais com imagem, preço, preço anterior/desconto, comissão, avaliação, vendas e loja — mapeamento de campos do productOfferV2 confirmado. |
| 7 | Links de afiliado válidos | **Validado** | 2026-12-03: link curto oficial gerado (`https://s.shopee.com.br/…`) via generateShortLink. |
| 8 | Mensagens promocionais | Testado | Smart Copy + E2E |
| 9 | Canal autorizado funcional | Dependente de credenciais | Telegram implementado e testado com fixtures; WhatsApp assistido **testado E2E** |
| 10 | Cadastro de campanhas | Testado | |
| 11 | Agendamento automático | Testado | ciclo 30 s, janelas, dias, fuso |
| 12 | Publicação em intervalos | Testado | intervalo mínimo por destino, 1 envio/destino/ciclo |
| 13 | Controle de repetidos | Testado | período, nunca repetir, queda de preço, idempotência |
| 14 | Registro de publicações | Testado | publications + publication_attempts |
| 15 | Tratamento de falhas | Testado | retry/backoff, unknown, permissões, offline |
| 16 | Funcionamento minimizado | Implementado | bandeja + motor independente da janela; não testado no Windows |
| 17 | Recuperação após reinício | Testado | `recover()` |
| 18 | Backup e restauração | Testado | VACUUM INTO + integrity_check + SHA-256 + restauração agendada |
| 19 | Instalador Windows | **Validado (instalação)** · desinstalação pendente | Setup NSIS + portátil gerados no GitHub Actions (windows-latest, run 45459968170, artefato `zaion-affiliate-studio-windows`). Typecheck, lint e 81 testes também passaram no Windows. Falta instalar/desinstalar em um PC real. |
| 20 | Manual de utilização | Implementado | `USER_GUIDE.md` |
| WA | WhatsApp em grupos tradicionais | Indisponível por restrição externa (automático) · Testado (assistido) | ver `INTEGRATIONS.md` |

**O MVP NÃO está concluído**: item 9 (canal real — Telegram) depende de credenciais; 16 (bandeja) e desinstalação ainda não testados no Windows.

## Módulos
| Módulo | Status |
|---|---|
| Fundação (Electron/React/TS/Tailwind/SQLite/testes/lint) | Testado |
| Banco, migrations, repositório | Testado |
| Cofre de credenciais | Testado (lógica) |
| Conector Shopee (Affiliate Open API) | Testado com fixtures · Dependente de credenciais |
| Mercado Livre, SHEIN, Amazon, AliExpress, Magalu, Temu | Pendente (CSV/manual funcionam) |
| Telegram Bot API | Testado com fixtures · Dependente de credenciais |
| WhatsApp modo assistido | Testado (E2E) |
| WhatsApp via Evolution API (não oficial, decisão do proprietário) | Testado com fixtures · Dependente do servidor VPS do proprietário |
| WhatsApp Cloud API (Groups) | Implementado · Dependente de aprovação OBA |
| Zaion Offer Score | Testado |
| Zaion AutoPilot (campanhas, fila, modos, recuperação) | Testado |
| Zaion Smart Copy + templates | Testado |
| Zaion Price Radar | Implementado (histórico real; atualização depende de integração) |
| Zaion Analytics / relatórios CSV | Implementado |
| Conversões Shopee (conversionReport) | Implementado · Dependente de credenciais |
| IA opcional (Ollama/OpenAI/Anthropic) | Testado (falhas e validação de saída) · não executado com provedor real |
| Agente de Copy (comportamento, conhecimento, proibidos, bloqueios) | Testado (automatizado) · não validado com IA real |
| Vídeo (Google Veo) e envio de vídeo no Telegram | Testado com fixtures · Dependente de credenciais Google Cloud |
| Interface (30 telas, tema claro/escuro) | Implementado · verificado por screenshots |
| Bandeja, instância única, autostart, prevenção de suspensão | Implementado · não testado no Windows |
| Backup/restauração | Testado |
| Empacotamento Windows | `.exe` empacotado + `.zip`; NSIS/portátil Bloqueado aqui |

## 📍 Ponto de retomada
1. Código publicado em github.com/zaiontechnology-dev/affiliatestudio (repositório **público** — recomendado torná-lo privado).
2. Baixar o artefato do GitHub Actions (ou rodar `scripts\build-windows.ps1`) → instalar → testar critérios 1, 16, 19.
3. Inserir credenciais Shopee (App ID/Secret) em *Contas de afiliados* → validar busca real, link real (critérios 5–7) e **revalidar nomes de campos** com a documentação do portal (`API_CAPABILITIES.md`).
4. Criar bot do Telegram + canal de teste próprio → autorizar envio de teste → ativar campanha em modo semiautomático (critério 9).
5. Próximo desenvolvimento: migrar para `safeStorage` assíncrono; conector AliExpress; testes de UI automatizados; assinatura de código.
