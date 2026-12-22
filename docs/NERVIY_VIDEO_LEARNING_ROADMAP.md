# NERVIY SERVION — roteiro de inteligência multimodal baseado nos vídeos

**Origem:** dez vídeos fornecidos pelo Criador nesta conversa.  
**Método realizado:** inspeção visual por amostragem de quadros. Os áudios ainda não foram transcritos integralmente; nenhum trecho não inspecionado deve ser apresentado como conhecimento confirmado.

## Referências e competências a desenvolver

| Vídeo | Tema observado | Competência candidata |
|---|---|---|
| 6381 / 6380 | Assistência por voz, APIs, automação autorizada e experimento ESP32 | Planejamento de integrações e diagnóstico de dispositivos com autorização |
| 6382 | Conversa por voz e interação multimodal | Sincronização de entrada/saída de voz e contexto multimodal |
| 6168 | Agente que coordena tarefas e ferramentas | Planejamento de trabalho, execução em etapas e aprovação humana |
| 6169 | Diagnóstico e medição de hardware | Benchmarks reproduzíveis e leitura de métricas reais |
| 6170 | Modelagem e criação 3D | Blender, malha, materiais, cenas e exportação |
| 6171 | Efeitos visuais generativos | Composição, animação e avaliação de VFX |
| 5749 | Agente operando cenas 3D | Bridge Blender autenticada, comandos limitados e pré-visualização |
| 5451 | Raciocínio, memória e análise de conteúdo | Estudo de vídeo/áudio, planejamento e comparação de resultados |
| 5450 | Desenvolvimento de aplicativos e telas de conta | UI, autenticação, transparência e privacidade |

## Pipeline pretendido

1. **Ingestão controlada:** identificar formato, duração, tamanho, origem e direitos de uso; informar ao usuário como a mídia será processada.
2. **Transcrição sincronizada:** obter áudio/transcrição com timestamps, separar falantes somente quando tecnicamente justificável e apresentar incerteza.
3. **Análise audiovisual:** selecionar quadros relevantes, criar capítulos, associar descrições aos timestamps e separar o que foi visto do que foi inferido.
4. **Extração de lições:** produzir conceito, pré-requisitos, passos de alto nível, ferramentas, limitações, riscos e fontes.
5. **Verificação:** gerar exercício ou tarefa prática; marcar competência como aprendida apenas depois de uma avaliação verificável.
6. **Memória recuperável:** guardar resumo, referência ao vídeo, timestamps, evidência e nível de confiança; respeitar exclusão, retenção e direitos autorais.
7. **Prática com aprovação:** projetos Blender, código e repositórios devem ocorrer em sandbox/branch separada com diff, testes e aprovação do Criador antes de qualquer publicação.

## Regras de integridade

- Não afirmar que o modelo Gemini/Claude foi retreinado. A melhoria prevista é memória, recuperação, ferramentas e avaliação externa ao modelo.
- Não conceder pontos de inteligência apenas por reproduzir um vídeo; exigir avaliação de entendimento e execução.
- Não inventar transcrição, benchmark, métricas de FPS, compatibilidade de hardware, disponibilidade de API ou conexão ESP32.
- Nenhuma integração pode controlar dispositivos físicos, modificar repositórios ou publicar conteúdo sem permissão específica.
- Guardar somente o conhecimento necessário; não versionar os arquivos de vídeo originais no GitHub.
- Para áudio, imagem e vídeo de terceiros, verificar licença, consentimento e limites de reprodução antes de processar ou armazenar.
- Preservar a experiência mobile-first e permitir redução de movimento; processamento pesado deve indicar progresso e poder ser cancelado.

## Critérios de aceite futuros

- Transcrição e player avançam juntos; tocar num trecho da lição salta ao timestamp de origem.
- Resumos e etapas citam timestamps e distinguem observação, inferência e recomendação.
- Testes verificam falsos timestamps, transcrição vazia, vídeo sem áudio, falha de rede, cancelamento e limite de tamanho.
- O perfil GEN permanece inalterado até avaliação aprovada.
- Execução de Blender/GitHub/ESP32 fica bloqueada por padrão até autorização, autenticação e limites de ferramenta.
