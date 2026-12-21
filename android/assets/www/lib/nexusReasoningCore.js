const crypto = require('node:crypto');

const INTENT_MODES = {
  CONVERSATIONAL: 'conversational',
  DIAGNOSTIC: 'diagnostic',
  PLANNING: 'planning',
  ENGINEERING: 'engineering',
  BLENDER_3D: '3d_blender',
  RESEARCH: 'research',
};

function classifyStrategicIntent(rawText) {
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  if (!text) {
    return { mode: INTENT_MODES.CONVERSATIONAL, complexity: 'low', shouldEmitPlan: false, mentionsRoblox: false };
  }

  const mentionsRoblox = /\b(roblox|luau|localscript|serverscriptservice|replicatedstorage|remoteevent)\b/i.test(lower);
  const mentionsBlender = /\b(blender|bpy|malha|mesh|rigging|armature|keyframe|uv|shader|pbr|render|3d)\b/i.test(lower);
  const mentionsDebug = /\b(erro|bug|falha|crash|stack|exception|500|404|403|429|latencia|nao funciona|não funciona|debug)\b/i.test(lower);
  const mentionsPlan = /\b(plano|planejar|arquitetura|roadmap|etapas|sistema|implementar|construir|criar app|criar backend|migrar|passo a passo)\b/i.test(lower);
  const mentionsResearch = /\b(comparar|pesquisar|explicar|diferenca|diferença|melhor abordagem|benchmark)\b/i.test(lower);

  const isGreetingOrShortBanter = text.length < 72
    && !mentionsPlan
    && !mentionsDebug
    && !mentionsBlender
    && !mentionsRoblox
    && !/\b(código|codigo|script|api|banco|postgres|docker|tarefa)\b/i.test(lower);

  if (isGreetingOrShortBanter) {
    return {
      mode: INTENT_MODES.CONVERSATIONAL,
      complexity: 'low',
      shouldEmitPlan: false,
      mentionsRoblox,
    };
  }

  if (mentionsBlender) {
    return {
      mode: INTENT_MODES.BLENDER_3D,
      complexity: text.length > 90 || mentionsPlan ? 'high' : 'medium',
      shouldEmitPlan: text.length > 60 || mentionsPlan,
      mentionsRoblox,
    };
  }

  if (mentionsPlan || text.length > 180) {
    return {
      mode: INTENT_MODES.PLANNING,
      complexity: 'high',
      shouldEmitPlan: true,
      mentionsRoblox,
    };
  }

  if (mentionsDebug) {
    return {
      mode: INTENT_MODES.DIAGNOSTIC,
      complexity: 'medium',
      shouldEmitPlan: text.length > 85,
      mentionsRoblox,
    };
  }

  if (mentionsResearch) {
    return {
      mode: INTENT_MODES.RESEARCH,
      complexity: 'medium',
      shouldEmitPlan: false,
      mentionsRoblox,
    };
  }

  return {
    mode: INTENT_MODES.ENGINEERING,
    complexity: 'medium',
    shouldEmitPlan: false,
    mentionsRoblox,
  };
}

function generateContextPlan(userText, intentResult) {
  const cleanGoal = String(userText || '').trim().slice(0, 96) || 'Solicitação Técnica';
  const mode = intentResult?.mode || INTENT_MODES.PLANNING;

  if (mode === INTENT_MODES.BLENDER_3D) {
    return {
      title: `Plano 3D: ${cleanGoal}`,
      steps: [
        { id: 'st_1', title: 'Validar conexão Blender Bridge ou modo offline', tool: 'blender_scene_op' },
        { id: 'st_2', title: 'Estruturar coleção e geometria base da cena', tool: 'blender_scene_op' },
        { id: 'st_3', title: 'Aplicar materiais PBR, câmera e iluminação', tool: 'blender_scene_op' },
        { id: 'st_4', title: 'Capturar viewport e inspecionar resultado visual', tool: 'blender_scene_op' },
      ],
    };
  }

  if (mode === INTENT_MODES.DIAGNOSTIC) {
    return {
      title: `Diagnóstico: ${cleanGoal}`,
      steps: [
        { id: 'st_1', title: 'Coletar sinais reais de erro, rota e logs', tool: 'system_diagnostics' },
        { id: 'st_2', title: 'Isolar causa raiz sem alterar dados salvos', tool: 'memory_lookup' },
        { id: 'st_3', title: 'Propor correção mínima e confirmar validação', tool: 'system_diagnostics' },
      ],
    };
  }

  return {
    title: `Execução: ${cleanGoal}`,
    steps: [
      { id: 'st_1', title: 'Analisar contexto do projeto e restrições atuais', tool: 'memory_lookup' },
      { id: 'st_2', title: 'Estruturar arquitetura e contratos necessários', tool: 'system_diagnostics' },
      { id: 'st_3', title: 'Gerar implementação verificável com segurança', tool: 'memory_save_entry' },
      { id: 'st_4', title: 'Consolidar resultado e próximos passos reais', tool: null },
    ],
  };
}

function stripInternalThoughts(rawText) {
  let out = String(rawText || '');
  out = out.replace(/<thought>[\s\S]*?<\/thought>/gi, '');
  out = out.replace(/<thinking>[\s\S]*?<\/thinking>/gi, '');
  out = out.replace(/thought_signature\s*[:=]\s*["']?[A-Za-z0-9+/=_-]+["']?/gi, '');
  return out.trim();
}

function buildAdaptiveReasoningDirective(intentResult) {
  if (!intentResult || intentResult.mode === INTENT_MODES.CONVERSATIONAL) {
    return [
      '[MODO DIÁLOGO HUMANO E NATURAL]',
      '- Converse como um ser humano inteligente, presente, empático e direto — responda exatamente à pergunta ou ao assunto da pessoa sem respostas mecânicas.',
      '- NÃO gere blocos burocráticos de plano (<nexus_plan>) nem mencione Roblox, Blender ou termos de servidor sem que a pessoa peça.',
      '- Adapte o tamanho e o tom da resposta ao ritmo da conversa e nunca exponha pensamentos internos (<thought> ou thought_signature).',
    ].join('\n');
  }

  const lines = [
    `[RACIOCÍNIO ESTRATÉGICO · MODO ${String(intentResult.mode).toUpperCase()}]`,
    '- Responda de forma específica, humana e direta exatamente ao que a pessoa perguntou, sem frases genéricas ou repetições mecânicas.',
    '- Nunca invente execuções de código, arquivos gerados ou métricas não verificadas.',
    '- Nunca exponha tags internas <thought> ou thought_signature na saída final.',
  ];
  if (!intentResult.mentionsRoblox) {
    lines.push('- O assunto NÃO é Roblox: não mencione Roblox, Luau ou Studio nesta resposta.');
  }
  return lines.join('\n');
}

function createNexusChatEvent(type, payload = {}, taskId = null) {
  return {
    eventId: `evt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: Date.now(),
    taskId: taskId || null,
    type: String(type || 'delta'),
    payload,
  };
}

module.exports = {
  INTENT_MODES,
  classifyStrategicIntent,
  generateContextPlan,
  stripInternalThoughts,
  buildAdaptiveReasoningDirective,
  createNexusChatEvent,
};
