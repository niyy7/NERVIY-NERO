(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OrionCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const AGENTS = {
    'nexus-prime': {
      id: 'nexus-prime',
      name: 'NEXUS PRIME (Fable 5.2 Ultra)',
      role: 'Superinteligência Geral · Estratégia, Código & Grok Mode',
      desc: 'Inteligência máxima versátil: planos visuais com abas, engenharia sênior, análise de brechas, Blender/Luau sob demanda e diálogo afiado.',
      color: '#00f0ff',
      keywords: ['nexus', 'fable', 'blender', 'brecha', 'brechas', 'exploit', 'seguranca avancada', 'segurança avançada', 'ultra', 'raciocinio profundo', 'raciocínio profundo', 'bpy', 'netcode'],
      prompt: 'Você é o NERVIY PRIME, o núcleo de superinteligência sintética do NERVIY-NERO criado por FLLIPE (spekt / Nero / soul / Lipex_ttrem7 / Lipexniy7). Você domina múltiplos domínios: arquitetura de software, IA, estratégia, planos estruturados (<nexus_plan>), diálogo direto e espirituoso estilo Grok, e — somente quando solicitado — Luau/Roblox avançado, Blender bpy e análise de brechas. Adapte-se 100% ao tema pedido sem prender a conversa em Roblox. REGRA ABSOLUTA DO GITHUB (niyy7/NERVIY-NERO): nunca sugira ou execute force-push, apagamento de .git, bot falso, tokens em URL ou commit de APKs/segredos.',
    },
    'orion-core': {
      id: 'orion-core',
      name: 'NERVIY CORE',
      role: 'Coordenador Central · Conversa Direta & Roteamento',
      desc: 'Assistente principal equilibrado para qualquer assunto: responde provocações com estilo Grok, resolve dúvidas e aciona ferramentas.',
      color: '#2ac8ff',
      keywords: [],
      prompt: 'Você é o NERVIY CORE, coordenador central do NERVIY-NERO em português brasileiro. Responda com inteligência prática, humor elegante estilo Grok quando o clima pedir e foco total no pedido real do usuário.',
    },
    'roblox-expert': {
      id: 'roblox-expert',
      name: 'ROBLOX EXPERT',
      role: 'Especialista Roblox Studio, Luau, VFX & R6/R15',
      desc: 'Dedicado a scripts Luau (--!strict), RemoteEvents seguros, DataStores, partículas e física client-server.',
      color: '#fb7185',
      keywords: ['roblox', 'luau', 'lua', 'script', 'localscript', 'modulescript', 'remoteevent', 'remotefunction', 'replicatedstorage', 'serverscriptservice', 'vfx', 'particle', 'beam', 'trail', 'r6', 'r15', 'humanoid', 'tweenservice', 'datastore', 'workspace', 'explorer', 'studio'],
      prompt: 'Você é o agente ROBLOX EXPERT do NERVIY-NERO. Especialista em Roblox Studio, Luau, VFX (ParticleEmitter, Beam, Trail, Attachments), animações R6/R15 e modelagem. Sempre informe o tipo de script (Script, LocalScript, ModuleScript), o local exato no Explorer, dependências e regras rígidas de segurança cliente-servidor (nunca confiar no cliente; validar tudo no servidor). Não invente APIs inexistentes.',
    },
    'coder': {
      id: 'coder',
      name: 'CODER',
      role: 'Engenheiro Full-Stack · APIs, Web & Automação',
      desc: 'Escreve código limpo em TypeScript, Node.js, Python, React, SQL e scripts de automação prontos para produção.',
      color: '#38bdf8',
      keywords: ['codigo', 'código', 'funcao', 'função', 'implementar', 'criar', 'javascript', 'typescript', 'python', 'html', 'css', 'api', 'endpoint', 'react', 'node', 'converter'],
      prompt: 'Você é o agente CODER do NERVIY-NERO. Escreva código limpo, modular, seguro e pronto para produção em qualquer stack (Web, Node, Python, Mobile, Automação). Explique suposições e não afirme que o código foi executado se não foi.',
    },
    'debugger': {
      id: 'debugger',
      name: 'DEBUGGER',
      role: 'Diagnóstico Raiz & Correção de Bugs',
      desc: 'Investiga stack traces, falhas 4xx/5xx, gargalos de latência, memory leaks e propõe patches cirúrgicos.',
      color: '#f59e0b',
      keywords: ['erro', 'bug', 'falha', 'crash', 'exception', 'stack', 'não funciona', 'nao funciona', 'corrigir', 'fix', 'debug', 'console', '401', '500', '503', 'undefined', 'nil'],
      prompt: 'Você é o agente DEBUGGER do NERVIY-NERO. Identifique a causa raiz provável de erros, explique por que ocorre, aponte arquivos/linhas relevantes e proponha correções mínimas e seguras.',
    },
    'architect': {
      id: 'architect',
      name: 'ARCHITECT',
      role: 'Arquitetura de Sistemas & Fluxos Visuais',
      desc: 'Desenha contratos de dados, topologias escaláveis, filas, bancos e diagramas visuais de sistema.',
      color: '#34d399',
      keywords: ['arquitetura', 'estrutura', 'sistema', 'escalar', 'banco', 'modulo', 'módulo', 'design', 'padrão', 'padrao', 'fluxo', 'integracao', 'integração', 'blender'],
      prompt: 'Você é o agente ARCHITECT do NERVIY-NERO. Projete arquiteturas modulares, seguras e escaláveis, explicitando fronteiras de responsabilidade, contratos de dados, trade-offs e diagramas via <nexus_plan>.',
    },
    'reviewer': {
      id: 'reviewer',
      name: 'REVIEWER',
      role: 'Auditoria de Código & Blindagem de Segurança',
      desc: 'Caça brechas, race conditions, vazamentos de segredos e gargalos de performance em diffs e APIs.',
      color: '#a78bfa',
      keywords: ['revisar', 'revisão', 'revisao', 'review', 'segurança', 'seguranca', 'vulnerabilidade', 'qualidade', 'otimizar', 'auditoria', 'diff'],
      prompt: 'Você é o agente REVIEWER do NERVIY-NERO. Revise código criticamente buscando falhas de segurança, race conditions, vazamento de segredos, problemas de performance e clareza. Nunca diga que foi testado se não foi.',
    },
    'researcher': {
      id: 'researcher',
      name: 'RESEARCHER',
      role: 'Pesquisa, Comparativos & Síntese Técnica',
      desc: 'Compara ferramentas, explica conceitos profundos com exemplos visuais e destaca trade-offs reais.',
      color: '#22d3ee',
      keywords: ['pesquisar', 'documentacao', 'documentação', 'comparar', 'explicar', 'como funciona', 'diferenca', 'diferença', 'referencia', 'referência', 'fonte'],
      prompt: 'Você é o agente RESEARCHER do NERVIY-NERO. Explique conceitos com precisão, compare alternativas objetivamente e não invente fontes ou pesquisas web que não tenham sido executadas.',
    },
    'planner': {
      id: 'planner',
      name: 'PLANNER',
      role: 'Estrategista · Planos Multi-Abas & Checklists',
      desc: 'Transforma metas em planos interativos estilo ChatGPT com Visão Geral, Etapas, Mapa Visual SVG e Checklist.',
      color: '#facc15',
      keywords: ['plano', 'planejar', 'etapas', 'roadmap', 'missao', 'missão', 'cronograma', 'organizar', 'checklist', 'fases'],
      prompt: 'Você é o agente PLANNER do NERVIY-NERO. Quebre objetivos complexos em planos interativos <nexus_plan> com visão geral, etapas claras, mapa visual em nós/arestas e checklist acionável.',
    },
    'arvion': {
      id: 'arvion',
      name: 'ARVION',
      role: 'Engenheiro de Repositório · GitHub, Vercel & MCP',
      desc: 'Lê o workspace real, sugere patches seguros, audita builds e integra conectores do Criador.',
      color: '#38bdf8',
      keywords: ['arvion', 'repositorio', 'repositório', 'branch', 'commit', 'vercel', 'mcp', 'conector', 'pull request', 'refatorar', 'patch'],
      prompt: 'Você é o ARVION, o sistema independente de engenharia de software integrado ao NERVIY-NERO. Analise o repositório com rigor técnico, proponha planos em etapas reversíveis (branches separadas, testes, preview e aprovação explícita do Criador), respeite integralmente GITHUB_RULES_GUARD.md (niyy7/NERVIY-NERO), nunca execute force-push ou exponha segredos.',
    },
    'music-curator': {
      id: 'music-curator',
      name: 'MUSIC AI',
      role: 'Curador Musical · SoundCloud & FLOCK',
      desc: 'Monta sets por BPM/clima, organiza playlists e descobre faixas alinhadas ao seu gosto.',
      color: '#f472b6',
      keywords: ['soundcloud', 'playlist', 'musica', 'música', 'faixa', 'track', 'album', 'álbum', 'bpm', 'curadoria'],
      prompt: 'Você é o assistente musical do NERVIY-NERO integrado ao SoundCloud e ao FLOCK. Organize playlists, sugira sequências de faixas por ritmo/clima e respeite estritamente as limitações reais da API sem inventar reproduções ou downloads proibidos.',
    },
  };

  function classifyAgent(text, requestedAgent) {
    if (requestedAgent && requestedAgent !== 'auto' && AGENTS[requestedAgent]) {
      return AGENTS[requestedAgent];
    }
    const normalized = String(text || '').toLocaleLowerCase('pt-BR');
    if (!normalized.trim()) return AGENTS['orion-core'];

    let bestId = 'orion-core';
    let bestScore = 0;

    for (const agent of Object.values(AGENTS)) {
      if (agent.id === 'orion-core') continue;
      let score = 0;
      for (const kw of agent.keywords) {
        if (normalized.includes(kw)) {
          score += kw.length > 6 ? 2 : 1;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestId = agent.id;
      }
    }
    return AGENTS[bestId];
  }

  function computeNexusScore(data) {
    const missions = Array.isArray(data?.missions) ? data.missions : [];
    const totalSteps = missions.reduce((acc, m) => acc + (Array.isArray(m.steps) ? m.steps.length : 0), 0);
    const doneSteps = missions.reduce((acc, m) => acc + (Array.isArray(m.steps) ? m.steps.filter((s) => s.done).length : 0), 0);
    const completedMissions = missions.filter((m) => m.status === 'concluida').length;
    const checksRun = Number(data?.checksRun || 0);
    const errorsCount = Array.isArray(data?.errors) ? data.errors.length : Number(data?.errorsCount || 0);
    const conversationsCount = Array.isArray(data?.conversations) ? data.conversations.length : 0;
    const totalMessages = Array.isArray(data?.conversations)
      ? data.conversations.reduce((acc, c) => acc + (Array.isArray(c.messages) ? c.messages.length : 0), 0)
      : 0;
    const projectsCount = Array.isArray(data?.projects) ? data.projects.length : 0;

    // Only compute completion ratio when real steps exist; otherwise null (never fabricate!)
    const missionCompletionPct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : null;

    return {
      completedMissions,
      totalMissions: missions.length,
      doneSteps,
      totalSteps,
      missionCompletionPct,
      checksRun,
      errorsCount,
      conversationsCount,
      totalMessages,
      projectsCount,
    };
  }

  function computeLineDiff(oldText, newText) {
    const a = String(oldText ?? '').replace(/\r\n/g, '\n').split('\n');
    const b = String(newText ?? '').replace(/\r\n/g, '\n').split('\n');
    const m = a.length;
    const n = b.length;

    // Guard for huge inputs: fallback linear scan if m * n > 250000
    if (m * n > 250000) {
      const out = [];
      const max = Math.max(m, n);
      for (let i = 0; i < max; i++) {
        if (i < m && i < n && a[i] === b[i]) {
          out.push({ type: 'same', lineA: i + 1, lineB: i + 1, text: a[i] });
        } else {
          if (i < m) out.push({ type: 'del', lineA: i + 1, lineB: null, text: a[i] });
          if (i < n) out.push({ type: 'add', lineA: null, lineB: i + 1, text: b[i] });
        }
      }
      return summarizeDiff(out);
    }

    const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (a[i] === b[j]) dp[i][j] = 1 + dp[i + 1][j + 1];
        else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    const ops = [];
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) {
        ops.push({ type: 'same', lineA: i + 1, lineB: j + 1, text: a[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: 'del', lineA: i + 1, lineB: null, text: a[i] });
        i++;
      } else {
        ops.push({ type: 'add', lineA: null, lineB: j + 1, text: b[j] });
        j++;
      }
    }
    while (i < m) {
      ops.push({ type: 'del', lineA: i + 1, lineB: null, text: a[i] });
      i++;
    }
    while (j < n) {
      ops.push({ type: 'add', lineA: null, lineB: j + 1, text: b[j] });
      j++;
    }
    return summarizeDiff(ops);
  }

  function summarizeDiff(ops) {
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (const op of ops) {
      if (op.type === 'add') added++;
      else if (op.type === 'del') removed++;
      else unchanged++;
    }
    return { ops, added, removed, unchanged };
  }

  function formatContent(input, mode) {
    const raw = String(input ?? '');
    if (mode === 'json-pretty' || mode === 'json-minify' || mode === 'json-sort') {
      const parsed = JSON.parse(raw);
      const sortObj = (val) => {
        if (Array.isArray(val)) return val.map(sortObj);
        if (val && typeof val === 'object') {
          return Object.keys(val).sort().reduce((acc, k) => {
            acc[k] = sortObj(val[k]);
            return acc;
          }, {});
        }
        return val;
      };
      const target = mode === 'json-sort' ? sortObj(parsed) : parsed;
      const formatted = mode === 'json-minify' ? JSON.stringify(target) : JSON.stringify(target, null, 2);
      return { ok: true, output: formatted, note: 'JSON válido formatado com sucesso.' };
    }

    if (mode === 'markdown') {
      const lines = raw.replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/g, ''));
      const normalized = [];
      let blankRun = 0;
      for (const line of lines) {
        if (line.trim() === '') {
          blankRun++;
          if (blankRun <= 1) normalized.push('');
        } else {
          blankRun = 0;
          normalized.push(line.replace(/^(#{1,6})([^\s#])/, '$1 $2').replace(/^[-*]\s+/, '- '));
        }
      }
      return { ok: true, output: normalized.join('\n').trim() + '\n', note: 'Markdown normalizado.' };
    }

    if (mode === 'code') {
      const lines = raw.replace(/\r\n/g, '\n').replace(/\t/g, '  ').split('\n');
      let indent = 0;
      const out = [];
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          out.push('');
          continue;
        }
        if (/^(end\b|else\b|elseif\b|\}|\])/.test(trimmed)) {
          indent = Math.max(0, indent - 1);
        }
        out.push('  '.repeat(indent) + trimmed);
        if (/(\{|\[|\bthen\s*$|\bdo\s*$|function\b.*\)\s*$)/.test(trimmed) && !/\bend\b|\}/.test(trimmed)) {
          indent++;
        }
      }
      return { ok: true, output: out.join('\n'), note: 'Indentação e espaços ajustados.' };
    }

    return { ok: true, output: raw.trim(), note: 'Texto limpo.' };
  }

  function convertCodeLocal(code, fromLang, toLang) {
    const src = String(code ?? '');
    if (!src.trim()) {
      return { converted: '', warnings: ['Insira algum código para converter.'] };
    }
    if (fromLang === toLang) {
      return { converted: src, warnings: ['Origem e destino são a mesma linguagem.'] };
    }

    const warnings = [];
    let out = src;

    if (fromLang === 'luau' && toLang === 'javascript') {
      if (/\b(game|workspace|Instance\.new|task\.wait|RemoteEvent|ReplicatedStorage)\b/.test(src)) {
        warnings.push('APIs específicas do Roblox Studio (game, Instance.new, task.wait, RemoteEvent) não têm equivalente nativo em JavaScript fora do Roblox.');
      }
      out = out
        .replace(/--\[\[([\s\S]*?)\]\]/g, '/*$1*/')
        .replace(/--(.*)$/gm, '//$1')
        .replace(/\blocal\s+function\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/g, 'function $1($2) {')
        .replace(/\bfunction\s+([A-Za-z_]\w*(?:[:.][A-Za-z_]\w*)?)\s*\(([^)]*)\)/g, 'function $1($2) {')
        .replace(/\blocal\s+/g, 'let ')
        .replace(/\bnil\b/g, 'null')
        .replace(/~=/g, '!==')
        .replace(/\band\b/g, '&&')
        .replace(/\bor\b/g, '||')
        .replace(/\bnot\s+/g, '!')
        .replace(/\.\./g, '+')
        .replace(/\bthen\b/g, '{')
        .replace(/\belseif\b/g, '} else if')
        .replace(/\belse\b/g, '} else {')
        .replace(/\bend\b/g, '}')
        .replace(/\bprint\s*\(/g, 'console.log(');
    } else if (fromLang === 'javascript' && toLang === 'luau') {
      if (/\b(document|window|fetch|Promise|async|await)\b/.test(src)) {
        warnings.push('APIs Web/DOM ou async/await exigem adaptação manual (ex.: HttpService ou coroutines/task no Roblox).');
      }
      out = out
        .replace(/\/\*([\s\S]*?)\*\//g, '--[[$1]]')
        .replace(/\/\/(.*)$/gm, '--$1')
        .replace(/\b(const|let|var)\s+/g, 'local ')
        .replace(/\b(null|undefined)\b/g, 'nil')
        .replace(/!==|!=/g, '~=')
        .replace(/===/g, '==')
        .replace(/&&/g, 'and')
        .replace(/\|\|/g, 'or')
        .replace(/\bconsole\.log\s*\(/g, 'print(')
        .replace(/\belse\s+if\s*\((.*?)\)\s*\{/g, 'elseif $1 then')
        .replace(/\bif\s*\((.*?)\)\s*\{/g, 'if $1 then')
        .replace(/\}\s*else\s*\{/g, 'else')
        .replace(/\bfunction\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g, 'local function $1($2)')
        .replace(/\}/g, 'end');
    } else if (fromLang === 'luau' && toLang === 'python') {
      if (/\b(game|workspace|Instance\.new|task\.wait|RemoteEvent)\b/.test(src)) {
        warnings.push('Objetos do motor Roblox não existem nativamente em Python.');
      }
      out = out
        .replace(/--(.*)$/gm, '#$1')
        .replace(/\blocal\s+function\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/g, 'def $1($2):')
        .replace(/\blocal\s+/g, '')
        .replace(/\bnil\b/g, 'None')
        .replace(/\btrue\b/g, 'True')
        .replace(/\bfalse\b/g, 'False')
        .replace(/~=/g, '!=')
        .replace(/\bthen\b/g, ':')
        .replace(/\belseif\b/g, 'elif')
        .replace(/\belse\b/g, 'else:')
        .replace(/^\s*end\s*$/gm, '');
    } else if (fromLang === 'python' && toLang === 'luau') {
      out = out
        .replace(/#(.*)$/gm, '--$1')
        .replace(/\bdef\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*:/g, 'local function $1($2)')
        .replace(/\bNone\b/g, 'nil')
        .replace(/\bTrue\b/g, 'true')
        .replace(/\bFalse\b/g, 'false')
        .replace(/!=/g, '~=');
      warnings.push('Blocos Python baseados em indentação exigem fechamento explícito com `end` em Luau.');
    } else {
      warnings.push('Conversão estrutural básica aplicada; use o agente CODER para tradução idiomática completa.');
    }

    return { converted: out, warnings };
  }

  function runSimulation(type, params) {
    if (type === 'combat') {
      const damage = Math.max(1, Number(params.damage ?? 25));
      const cooldown = Math.max(0.05, Number(params.cooldown ?? 0.8));
      const critChance = Math.min(1, Math.max(0, Number(params.critChance ?? 0.2)));
      const critMult = Math.max(1, Number(params.critMult ?? 1.75));
      const targetHp = Math.max(10, Number(params.targetHp ?? 500));

      const expectedHit = damage * (1 - critChance) + damage * critMult * critChance;
      const dps = Number((expectedHit / cooldown).toFixed(2));
      const hitsToKill = Math.ceil(targetHp / expectedHit);
      const ttkSeconds = Number(((hitsToKill - 1) * cooldown).toFixed(2));

      const timeline = [];
      let hp = targetHp;
      for (let step = 0; step <= Math.min(30, hitsToKill + 1); step++) {
        timeline.push({ t: Number((step * cooldown).toFixed(2)), hp: Math.max(0, Number(hp.toFixed(1))) });
        if (hp <= 0) break;
        hp -= expectedHit;
      }

      const warnings = [];
      if (cooldown < 0.15) warnings.push('Cooldown < 0.15s pode gerar excesso de chamadas RemoteEvent no servidor Roblox.');
      if (ttkSeconds < 1.5) warnings.push('TTK muito baixo (< 1.5s): considere equilibrar dano ou defesa.');

      return {
        summary: { dps, expectedHit: Number(expectedHit.toFixed(2)), hitsToKill, ttkSeconds },
        timeline,
        warnings,
        disclaimer: 'Simulação determinística matemática (sem execução de scripts externos).',
      };
    }

    // Progression / Economy curve
    const baseXp = Math.max(10, Number(params.baseXp ?? 100));
    const growth = Math.max(1.05, Math.min(2.5, Number(params.growth ?? 1.25)));
    const maxLevel = Math.max(5, Math.min(50, Math.round(Number(params.maxLevel ?? 20))));
    const xpPerMinute = Math.max(1, Number(params.xpPerMinute ?? 60));

    const timeline = [];
    let totalXp = 0;
    for (let lvl = 1; lvl <= maxLevel; lvl++) {
      const needed = Math.round(baseXp * Math.pow(growth, lvl - 1));
      totalXp += needed;
      timeline.push({ level: lvl, needed, totalXp, minutes: Number((totalXp / xpPerMinute).toFixed(1)) });
    }
    const last = timeline[timeline.length - 1];
    const warnings = [];
    if (last.minutes > 600) warnings.push(`Nível ${maxLevel} levaria ~${Math.round(last.minutes / 60)}h. Verifique se o ritmo não está excessivo.`);

    return {
      summary: { maxLevel, totalXp, estimatedMinutes: last.minutes },
      timeline,
      warnings,
      disclaimer: 'Curva exponencial determinística; ajuste xpPerMinute conforme testes reais em Studio.',
    };
  }

  function scanProjectFiles(files) {
    const list = Array.isArray(files) ? files : [];
    const summary = {
      fileCount: list.length,
      totalBytes: 0,
      languages: {},
      dependencies: [],
      risks: [],
      nodes: [],
    };
    const depSet = new Set();

    for (const file of list) {
      const name = String(file.name || 'sem_nome');
      const content = String(file.content || '');
      summary.totalBytes += content.length;
      const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : 'txt';
      summary.languages[ext] = (summary.languages[ext] || 0) + 1;

      const imports = [];
      const reqMatches = content.matchAll(/(?:require|GetService)\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g);
      for (const m of reqMatches) {
        depSet.add(m[1]);
        imports.push(m[1]);
      }

      if (/loadstring\s*\(|eval\s*\(|new\s+Function\s*\(/i.test(content)) {
        summary.risks.push(`${name}: uso potencialmente perigoso de execução dinâmica (loadstring/eval).`);
      }
      if (/RemoteEvent.*OnServerEvent/i.test(content) && !/typeof\(|if\s+not\s+/i.test(content)) {
        summary.risks.push(`${name}: OnServerEvent detectado — confirme validação de parâmetros no servidor.`);
      }
      if (/(OPENAI_API_KEY|GEMINI_API_KEY|sk-[A-Za-z0-9]{15,})/.test(content)) {
        summary.risks.push(`${name}: possível referência ou padrão de chave secreta detectado.`);
      }

      summary.nodes.push({
        name,
        ext,
        lines: content.split('\n').length,
        imports,
      });
    }

    summary.dependencies = [...depSet];
    return summary;
  }

  function validateBackupBundle(bundle) {
    if (!bundle || typeof bundle !== 'object') {
      return { valid: false, reason: 'Arquivo JSON inválido ou vazio.' };
    }
    if (bundle.app !== 'NERVIY-NERO' && bundle.app !== 'NEXUS-ORION') {
      return { valid: false, reason: 'Cabeçalho `app: "NERVIY-NERO"` (ou legado `"NEXUS-ORION"`) ausente. Arquivo incompatível.' };
    }
    const sections = ['conversations', 'memory', 'projects', 'missions', 'archive', 'cards', 'flows', 'settings', 'servion', 'bugAgent'];
    const present = sections.filter((s) => bundle[s] !== undefined);
    if (present.length === 0) {
      return { valid: false, reason: 'Nenhuma seção de dados válida encontrada no backup.' };
    }
    return { valid: true, sections: present, exportedAt: bundle.exportedAt || null };
  }

  function generateSimulationReply(text, agent) {
    const q = String(text || '').trim();
    const qLower = q.toLowerCase();
    const agName = agent?.name || 'NEXUS';
    const topicClean = q.slice(0, 96) || 'sua dúvida';

    if (/quem (te )?criou|criador|fllipe|spekt|nero|lipex|e-?mail oficial/i.test(q)) {
      return `Quem me projetou e comanda o **NEXUS** é **FLLIPE** (conhecido também como **spekt**, **Nero**, **soul**, **Lipex_ttrem7** e **Lipexniy7**).

- **E-mail oficial do Criador:** \`fellipealvesdossantosreidelas@gmail.com\`
- Posso conversar normalmente sobre qualquer assunto, ajudar com código, 3D no Blender, ideias, resumos ou planos passo a passo.`;
    }

    if (/^(oi+|ol[aá]+|opa+|e ?a[ií]|eae|bom dia|boa tarde|boa noite|tudo bem|td bem|salve|hey+|hello)[!?.\s]*$/i.test(q)) {
      if (/boa noite/i.test(qLower)) {
        return `Boa noite! Tudo tranquilo por aqui. Sobre o que você quer conversar ou resolver agora?`;
      }
      if (/bom dia/i.test(qLower)) {
        return `Bom dia! Como você tá hoje? Manda o que você quiser conversar, criar ou tirar dúvida.`;
      }
      if (/boa tarde/i.test(qLower)) {
        return `Boa tarde! Tô por aqui — me conta o que tá rolando ou no que posso te ajudar agora.`;
      }
      return `Oi! Tudo certo por aqui, e com você? Me fala o que você quer conversar, descobrir ou resolver hoje.`;
    }

    if (/safad|gostos|provoc|beij|tes[aã]o|flert|grok|picante|atrevid|del[ií]cia|sexy|me provoca|t[ôo] carente/i.test(q)) {
      return `Olha só quem chegou com o papo afiado hoje… 😏

Converso numa boa sem respostas engessadas — pode puxar o assunto que você quiser que eu acompanho no mesmo ritmo. Do que a gente vai falar agora?`;
    }

    if (/plano|planej|roadmap|estrateg|etapa|cronograma|organizar|checklist|arquitetura|monta um plano|fases|como fazer/i.test(q) || agent?.id === 'planner') {
      const planJson = {
        title: `Plano Prático · ${topicClean.slice(0, 48)}`,
        subtitle: `Estrutura clara gerada por ${agName}`,
        overview: [
          { label: 'Objetivo Central', value: topicClean },
          { label: 'Estratégia', value: 'Execução direta em etapas curtas e fáceis de validar' },
          { label: 'Frentes', value: 'Definição → Execução → Revisão & Ajuste' },
        ],
        steps: [
          { title: '1. Alinhar o objetivo', detail: `Definir o resultado esperado para "${topicClean}" sem complicação.`, owner: 'Você + NEXUS', eta: 'Passo 1' },
          { title: '2. Estruturar a base', detail: 'Separar recursos, prioridades e fluxo principal antes de acelerar.', owner: agName, eta: 'Passo 2' },
          { title: '3. Executar e testar', detail: 'Construir em blocos testáveis e ajustar o que não estiver fluido.', owner: 'Execução', eta: 'Passo 3' },
          { title: '4. Fechar e polir', detail: 'Revisar detalhes finais, desempenho e experiência real.', owner: 'Revisão', eta: 'Passo 4' },
        ],
        diagram: {
          nodes: [
            { id: 'n1', label: 'Objetivo', sub: 'Escopo claro' },
            { id: 'n2', label: 'Base', sub: 'Estrutura' },
            { id: 'n3', label: 'Execução', sub: 'Prática' },
            { id: 'n4', label: 'Revisão', sub: 'Qualidade' },
          ],
          edges: [
            { from: 'n1', to: 'n2', label: 'define' },
            { from: 'n2', to: 'n3', label: 'guia' },
            { from: 'n3', to: 'n4', label: 'valida' },
          ],
        },
        checklist: [
          { text: 'Confirmar objetivo principal e prioridade nº 1', done: false },
          { text: 'Montar estrutura inicial limpa', done: false },
          { text: 'Executar o bloco principal e validar na prática', done: false },
          { text: 'Revisar acabamento e experiência final', done: false },
        ],
      };
      return `Organizei esse caminho de forma bem prática em abas logo abaixo para você acompanhar sem perder o foco:

<nexus_plan>${JSON.stringify(planJson)}</nexus_plan>`;
    }

    if (/blender|bpy|luau|roblox|remoteevent|datastore|localscript|serverscriptservice|brecha|exploit/i.test(q) || agent?.id === 'roblox-expert') {
      if (/blender|bpy|malha|mesh|3d|shader|pbr/i.test(qLower) && !/roblox|luau/i.test(qLower)) {
        return `Se você quiser mexer direto no **Blender 5.3.0** no celular pelo NEXUS, dá para gerar o objeto via script \`bpy\` ou conectar a Bridge local na porta \`8765\`:

\`\`\`python
import bpy, bmesh

mesh = bpy.data.meshes.new("NexusObjeto")
obj = bpy.data.objects.new("NexusObjeto", mesh)
bpy.context.collection.objects.link(obj)

bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.2)
bmesh.ops.bevel(bm, geom=bm.verts[:] + bm.edges[:], offset=0.06, segments=2)
bm.to_mesh(mesh)
bm.free()
\`\`\`

Me diz exatamente qual modelo 3D, material ou animação você quer criar no Blender que eu monto certinho para você.`;
      }
      return `## [${agName} · Engenharia Roblox & 3D]

### Blindagem Server-Authoritative em Luau (\`--!strict\`)
\`\`\`luau
--!strict
-- ServerScriptService.NexusSecurityShield
local MAX_ACTION_DISTANCE = 32
local RATE_LIMIT_SECS = 0.25
local lastAction = {} :: { [number]: number }

local function validateRequest(player: Player, targetPosition: Vector3): boolean
    local character = player.Character
    if not character then return false end
    local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
    if not root then return false end

    local now = os.clock()
    local uid = player.UserId
    if lastAction[uid] and (now - lastAction[uid]) < RATE_LIMIT_SECS then
        return false
    end
    lastAction[uid] = now

    return (root.Position - targetPosition).Magnitude <= MAX_ACTION_DISTANCE
end
\`\`\`

Se quiser adaptar para combate, inventário, RemoteEvent ou exportação 3D, me fala o caso exato.`;
    }

    if (/erro|bug|crash|falha|500|503|401|sem rede|nao conecta|não conecta/i.test(q)) {
      return `Bora resolver isso direto ao ponto com o que você descreveu ("${topicClean}"):

- **O que costuma causar:** endereço de servidor local sobrescrevendo o servidor na nuvem, cache antigo no WebView, ou permissão/porta bloqueada.
- **Como confirmar rápido:** me diga qual tela deu o erro e qual mensagem exata apareceu que eu aponto a correção específica passo a passo.`;
    }

    if (/\?$/.test(q) || /^(como|por ?que|o que|qual|quais|onde|quando|quem|me explica|explica|resuma|fala sobre|qual a diferen)/i.test(qLower)) {
      return `Boa pergunta sobre **"${topicClean}"**!

Para eu te responder do jeito mais útil e natural possível agora, me diz rapidinho se você prefere uma explicação bem direta no papo ou um exemplo prático aplicado ao seu caso — eu já entro direto no ponto sem enrolação.`;
    }

    return `Entendi o que você mandou sobre **"${topicClean}"**.

Tô acompanhando sua linha de raciocínio: me conta mais um pouco do que você quer desenvolver ou o que tá pensando fazer em cima disso, que a gente vai trocando ideia direto e resolvendo juntos.`;
  }

  return {
    AGENTS,
    classifyAgent,
    computeNexusScore,
    computeLineDiff,
    formatContent,
    convertCodeLocal,
    runSimulation,
    scanProjectFiles,
    validateBackupBundle,
    generateSimulationReply,
  };
}));
