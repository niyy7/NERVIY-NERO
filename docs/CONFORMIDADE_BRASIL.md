# Conformidade Brasil — NERVIY-NERO

**Status:** diagnóstico técnico e roteiro de implementação; não é parecer jurídico nem certificação de conformidade.  
**Revisão:** 21/12/2026. Revalidar a legislação e a aplicabilidade antes de cada lançamento comercial.

## 1. Escopo e regra de segurança

O NERVIY-NERO é uma aplicação web/PWA/Android que reúne IA, perfis, comunidades, mensagens e recursos multimídia. Por isso, a análise considera comércio eletrônico quando houver oferta/contratação de serviço ao consumidor, proteção de dados quando houver tratamento de dados pessoais, acessibilidade e regras de proteção de crianças e adolescentes quando o serviço for direcionado ou provavelmente acessado por esse público.

**Não existe uma única regra que obrigue todo aplicativo, em qualquer situação, a implementar exatamente o mesmo botão de cancelamento.** As obrigações dependem do serviço, da forma de contratação, do setor regulado, do público e do local de estabelecimento do fornecedor.

O painel do System Manager é uma lista de lacunas observadas no código. Um estado "PENDENTE" não significa automaticamente infração; significa que a implementação ou a evidência não foi confirmada.

## 2. Cancelamento, arrependimento e assinaturas

### Decreto Federal 7.962/2013 — comércio eletrônico

Antes da contratação, a experiência deve apresentar as informações exigidas sobre o fornecedor, o serviço e o preço, incluindo os elementos relevantes para a decisão do consumidor. O contrato deve ser resumido antes da contratação, os erros de preenchimento devem poder ser corrigidos, e uma cópia conservável do contrato deve ser disponibilizada imediatamente após a contratação.

O art. 4º, V e VI, exige atendimento eletrônico adequado para demandas de informação, dúvidas, reclamações, suspensão ou cancelamento do contrato, com confirmação imediata do recebimento pelo mesmo meio utilizado. O parágrafo único prevê manifestação do fornecedor em até cinco dias.

O art. 5º exige informação clara sobre como exercer o direito de arrependimento. Para esse direito, o consumidor pode utilizar a mesma ferramenta usada na contratação. O recebimento do pedido deve ser confirmado imediatamente; quando houver pagamento, o fornecedor deve comunicar imediatamente a instituição de pagamento ou administradora para impedir o lançamento ou efetivar o estorno, conforme o caso.

### Código de Defesa do Consumidor — art. 49

Em contratação fora do estabelecimento comercial, inclusive pela internet, o consumidor pode exercer o direito de arrependimento no prazo legal de sete dias, contado nos termos do art. 49. Os valores pagos durante o prazo de reflexão devem ser devolvidos de imediato e monetariamente atualizados.

**Distinção importante:** o pedido de cancelamento de um contrato e o direito de arrependimento de sete dias não são a mesma coisa. A interface deve explicar o efeito aplicável sem criar renúncia ou obstáculo ao direito legal.

### Requisitos de produto para uma futura assinatura paga

Quando houver cobrança recorrente real, implementar e testar:

- preço total, moeda, periodicidade, data de início, renovação, teste gratuito (se houver), limites, condições e fornecedor antes da confirmação;
- confirmação da contratação e acesso duradouro ao comprovante/termo;
- área de conta com plano atual, próxima renovação e histórico de cobranças;
- ação clara de cancelamento dentro do produto e pelo mesmo canal de contratação, sem exigir contato externo adicional ou retenção forçada;
- confirmação imediata do pedido e registro de data/hora, plano, usuário e identificador da transação;
- sincronização com o provedor real de pagamento por API/webhook, com idempotência, auditoria e tratamento de falhas;
- política de reembolso que preserve o direito de arrependimento e outras garantias legais.

**Situação observada no repositório:** não foi identificada integração operacional de cobrança recorrente com gateway de pagamento. A funcionalidade de seguir/assinar um criador no KlyraTalk é uma relação social, não uma assinatura financeira. O botão de excluir conta também não é cancelamento de cobrança. Portanto, planos pagos e checkout devem permanecer desativados até existir provedor real, contratos, identidade do fornecedor, webhooks e fluxo de cancelamento/estorno testado. Não mostrar um botão de cancelamento que apenas altere a interface sem cancelar a cobrança.

## 3. Atendimento e SAC: aplicabilidade

O Decreto Federal 13.135/2026 atualizou regras de SAC, mas seu campo de aplicação não deve ser estendido automaticamente a todo SaaS ou aplicativo. A incidência depende do enquadramento do fornecedor em serviço regulado pelo Poder Executivo federal e das regras do órgão regulador; há disposições próprias para serviços financeiros e de pagamento regulados.

Antes de ativar um canal comercial, confirmar com assessoria jurídica se a atividade do NERVIY-NERO está no âmbito de algum regulador setorial. Não anunciar atendimento humano 24 horas como obrigação universal. Para comércio eletrônico comum, observar desde já o Decreto 7.962/2013 e oferecer atendimento eletrônico eficaz.

## 4. LGPD e direitos dos titulares

O produto deve informar, de forma clara, quem é o controlador, quais dados são tratados, finalidades, bases legais, compartilhamentos, retenção, medidas de segurança e canal para solicitações. O canal de contato do titular deve ser acessível.

Preparar fluxos verificáveis para confirmação e acesso, correção, informação sobre compartilhamento, anonimização/bloqueio/eliminação quando cabível, portabilidade nos termos aplicáveis e revogação de consentimento. A exclusão não é absoluta: dados podem ser conservados nas hipóteses legais do art. 16, com acesso restrito e finalidade documentada.

**Situação observada:** a ação atual de exclusão de conta remove registros da base local de contas, mas não foi demonstrada exclusão em cascata de todos os dados do Firestore, conteúdos sociais, memórias locais, backups e provedores externos. O armazenamento em diretório temporário no ambiente serverless também exige uma arquitetura persistente. Não declarar "exclusão completa LGPD" até mapear, executar e auditar o ciclo de vida dos dados.

## 5. Crianças e adolescentes — ECA Digital

A Lei 15.211/2025 aplica-se a produtos e serviços de tecnologia direcionados a crianças/adolescentes ou de acesso provável por eles. Como o produto contém comunidade, perfis, mensagens e ferramentas de IA, a aplicabilidade deve ser avaliada antes de disponibilizar essas áreas ao público.

O plano de adequação deve cobrir, conforme o papel e a funcionalidade do serviço: garantia de direitos e melhor interesse, classificação e adequação etária, mecanismos proporcionais de aferição de idade quando exigidos, proteção por padrão, supervisão parental, opções para restringir compras e contatos, denúncia e tratamento de conteúdo nocivo, transparência e revisão regular dos recursos de IA. Não usar apenas autodeclaração de idade como garantia suficiente quando a lei exigir mecanismo de aferição.

Regras específicas de vínculo entre contas de menores e responsáveis dependem da classificação do serviço como rede social e dos dispositivos legais aplicáveis. A implementação precisa de análise jurídica do produto e de desenho de privacidade; não coletar documentos ou dados biométricos sem necessidade e avaliação de impacto.

## 6. Acessibilidade

A Lei Brasileira de Inclusão, art. 63, exige acessibilidade nos sítios de internet mantidos por empresas com sede ou representação no Brasil ou órgãos públicos, seguindo melhores práticas e diretrizes internacionais, com símbolo de acessibilidade em destaque.

No Estado do Rio de Janeiro, a Lei estadual 11.028/2025 trata de acessibilidade para sites de empresas públicas e privadas estabelecidas no Estado e descreve recursos assistivos possíveis, como contraste, destaque de links, guia/máscara de leitura, ajuste de texto, texto alternativo e pausa de animações. Confirmar o enquadramento territorial e revisar o texto legal integral.

Auditar teclado, foco visível, leitor de tela, contraste, rótulos, texto alternativo, legendas, zoom, redução/pausa de movimento, mensagens de erro acessíveis e navegação mobile. Um seletor visual de contraste, por si só, não prova acessibilidade.

## 7. Segurança e operação

- Remover caminhos de autenticação privilegiada por segredo fixo ou fallback embutido; exigir credencial forte configurada no servidor e autenticação verificável.
- Usar armazenamento persistente com controle de acesso, backup, retenção e restauração testados; não tratar diretório temporário serverless como banco durável.
- Aplicar rate limiting compatível com múltiplas instâncias, logs sem segredos, proteção contra CSRF, validação de entrada e gestão de vulnerabilidades.
- Manter processo de resposta a incidentes e avaliar os critérios/prazos de comunicação à ANPD e aos titulares conforme a LGPD e a regulamentação vigente.
- Revisar permissões dos workflows do GitHub e nunca usar senhas padrão para assinar builds. A credencial de assinatura deve existir somente em secrets do ambiente de build; falhar de forma segura quando não configurada.

## 8. Portão de lançamento comercial

Não ativar checkout, renovação automática ou planos pagos enquanto todos os itens abaixo não forem verdadeiros e testados:

1. Identidade e contato reais do fornecedor, operador e canal de atendimento publicados.
2. Termos, aviso de privacidade, cookies e resumo pré-contratual revisados e publicados.
3. Provedor de pagamento contratado por um responsável legal/entidade habilitada, com webhooks autenticados e fluxo de estorno.
4. Cancelamento e arrependimento funcionam no mesmo meio de contratação, com confirmação e trilha auditável.
5. Armazenamento persistente, exportação e exclusão de dados testados em todos os serviços integrados.
6. Recursos de proteção de menores e acessibilidade avaliados e testados.
7. Revisão jurídica final e registro de evidências dos testes.

Esta lista é uma base técnica de prontidão, não substitui aconselhamento jurídico, contábil ou regulatório.

## 9. Fontes oficiais para revisão

- Código de Defesa do Consumidor, Lei 8.078/1990, arts. 6, 31, 46–49 e 56: https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm
- Decreto 7.962/2013, comércio eletrônico, especialmente arts. 2, 4 e 5: https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm
- LGPD, Lei 13.709/2018, especialmente arts. 6, 18, 19, 41, 46 e 48: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
- Estatuto Digital da Criança e do Adolescente, Lei 15.211/2025: https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm
- Lei Brasileira de Inclusão, Lei 13.146/2015, art. 63: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm
- Lei estadual RJ 11.028/2025: https://www.legisweb.com.br/legislacao/?id=486817 (conferir publicação no Diário Oficial/ALERJ antes de parecer).
- Decreto 13.135/2026, SAC e campo de aplicação: https://www2.camara.leg.br/legin/fed/decret/2026/decreto-13135-9-outubro-2026-800053-publicacaooriginal-181591-pe.html
- ANPD — Direitos dos titulares: https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares

