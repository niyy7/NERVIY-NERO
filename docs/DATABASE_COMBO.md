# NERVIY-NERO — combo gratuito de dados

Status em 22/12/2026: arquitetura registrada no repositório. Apenas Prisma Postgres está integrado ao adaptador atual. Neon e Upstash ainda não estão conectados, não recebem dados e não participam de failover.

## Desenho: três serviços, três responsabilidades

| Serviço | Responsabilidade | Dados permitidos | Não deve guardar |
|---|---|---|---|
| Prisma Postgres | Banco principal transacional e fonte oficial da verdade | Contas, sessões, VEYRA/ledger, FLOCK, Music, SERVION, Cofre de IA cifrado, Memória Evolution, tarefas, regras, agendas e metadados de publicação OTA após as migrações | Chaves em texto puro, tokens de conexão ou secrets |
| Neon Postgres | Ambiente separado de validação de migrações e ensaio de exportação/restauração | Dados sintéticos e fixtures; futuramente uma cópia controlada e minimizada para teste de recuperação | Escritas ativas dos usuários ou segunda fonte de verdade |
| Upstash Redis | Rate limit compartilhado do chat e cache temporário opcional | Contadores com TTL e cache não autoritativo | Contas, saldo, ledger, sessões duráveis, memória do usuário, Cofre de IA ou checkpoints oficiais |

**Não dividir contas, saldos ou usuários entre os três serviços.** A aplicação precisa de um único banco autoritativo para transações de negócio. A quota gratuita de serviços diferentes não deve ser somada como se fosse um único volume, e Neon não é réplica de Prisma automaticamente.

## Limites gratuitos consultados

- **Prisma Postgres Free:** 2 GB, 200.000 operações SQL/mês e até 50 bancos; sem backup diário incluído e recuperação pontual com janela de 12 horas. É o limite do banco principal atual. Fonte: https://www.prisma.io/pricing
- **Neon Free:** 1 GB por projeto, 100 CU-hours/mês, 5 GB de transferência pública por projeto, janela de restauração instantânea de 6 horas e um snapshot manual. Fonte: https://neon.com/docs/introduction/plans
- **Upstash Redis Free:** 250 MB, 500.000 comandos/mês e 10 GB de largura de banda mensal. Fonte: https://upstash.com/pricing/redis

Os limites e termos dos planos podem mudar. Os planos gratuitos são úteis para desenvolvimento e beta pequeno, mas não equivalem a alta disponibilidade, replicação automática nem política empresarial de backup.

## Variáveis previstas — nunca no código do cliente

- Principal: `PRISMA_DIRECT_TCP_URL` (já esperado pelo adaptador; conexão direta Prisma Postgres, não pooled).
- Ambiente isolado: `NEON_DATABASE_URL` (futuro, somente preview/validação).
- Cache: `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` (futuro, somente servidor).

Não adicionar valores a `.env`, GitHub, commits ou JavaScript do navegador. Configurar secrets somente no ambiente de hospedagem correto e sem compartilhar o valor no chat. O token Redis nunca deve ser tratado como fallback de banco SQL.

## Estado da integração

1. Prisma Postgres é o único banco conectado ao código de persistência atual. O driver `@prisma/ppg` espera a conexão direta Prisma. O estado de publicação OTA agora usa o namespace durável `ota_releases` e a migração `0003_durable_ota_releases.sql`.
2. Neon está reservado para executar migrações e validar exportações/restaurações em ambiente isolado; ainda não existe integração de runtime nem cópia de dados.
3. Existe um adaptador Upstash Redis opcional para limite compartilhado de requisições no chat. Ele só entra em operação quando `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` forem configurados no servidor; sem essas variáveis, o limite local continua como fallback. Não é fonte de dados de negócio.
4. Nenhum failover Prisma → Neon foi implementado. Se o principal falhar, a aplicação deve bloquear operações que exigem persistência, em vez de escrever em outra base e criar divergência.
5. Não habilitar `NEXUS_REQUIRE_DATABASE=1` até todas as migrações, importação controlada e testes de integração reais estarem concluídos.

## Próximas etapas

1. Criar os projetos gratuitos nas três plataformas, sem importar dados reais.
2. Conectar primeiro o projeto Vercel correto ao repositório atual e configurar somente o Prisma principal.
3. Aplicar as migrações SQL em ordem e validar as contagens/IDs do estado exportado.
4. Conectar Neon somente como projeto de preview para ensaios de migração/restore, usando fixtures minimizadas.
5. Adicionar adapter Redis com TTL explícito e fallback seguro para cache; nunca usar Redis para saldos ou estado canônico.
6. Executar testes concorrentes, de rollback, re-deploy/cold-start e restauração antes de habilitar o modo durável em produção.

## Proteção de dados

Não copiar automaticamente dados de contas para Neon ou Redis. Qualquer exportação/importação exige inventário, validação local de IDs únicos, saldos, ledger e contagens, e aprovação antes de usar dados reais. Cofre de IA deve guardar apenas ciphertext; a chave de cifragem permanece como secret server-only.
