import { AppError } from '../errors/AppError.js';
import type { NexusCoreConfig } from '../config/env.js';

export interface AiCompletionRequest {
  prompt: string;
  systemPrompt?: string;
  maxOutputTokens?: number;
}

export interface AiCompletionResponse {
  provider: string;
  text: string;
  simulatedForTest: boolean;
}

export interface AiProviderAdapter {
  readonly id: string;
  isConfigured(): boolean;
  complete(req: AiCompletionRequest): Promise<AiCompletionResponse>;
}

export class UnconfiguredAiProvider implements AiProviderAdapter {
  public readonly id = 'unconfigured';

  isConfigured(): boolean {
    return false;
  }

  async complete(): Promise<AiCompletionResponse> {
    throw new AppError(
      503,
      'AI_PROVIDER_UNCONFIGURED',
      'Nenhum provedor de IA configurado no NEXUS CORE. Configure a chave via variável de ambiente.',
    );
  }
}

export class SimulatedTestAiProvider implements AiProviderAdapter {
  public readonly id = 'simulated-test-only';

  constructor(private readonly nodeEnv: string) {
    if (nodeEnv !== 'test') {
      throw new AppError(
        500,
        'SIMULATION_FORBIDDEN',
        'Provedor simulado é estritamente proibido fora do ambiente automatizado de testes.',
      );
    }
  }

  isConfigured(): boolean {
    return this.nodeEnv === 'test';
  }

  async complete(req: AiCompletionRequest): Promise<AiCompletionResponse> {
    if (this.nodeEnv !== 'test') {
      throw new AppError(403, 'SIMULATION_FORBIDDEN', 'Simulação bloqueada fora de NODE_ENV=test.');
    }
    return {
      provider: this.id,
      text: `[TEST-ACK] ${req.prompt.slice(0, 120)}`,
      simulatedForTest: true,
    };
  }
}

export function createAiProvider(cfg: NexusCoreConfig): AiProviderAdapter {
  if (cfg.aiProviderMode === 'test_simulated') {
    return new SimulatedTestAiProvider(cfg.nodeEnv);
  }
  return new UnconfiguredAiProvider();
}
