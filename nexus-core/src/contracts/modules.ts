import { z } from 'zod';

export type CoreModuleId =
  | 'NEXUS_AXIOM'
  | 'FLOCK'
  | 'KLYRATALK'
  | 'VYNTARA'
  | 'SANTRA'
  | 'AUTH_CORE'
  | 'MEMORY_CORE'
  | 'FILES_CORE'
  | 'AI_CORE';

export interface IntegrationContract {
  id: CoreModuleId;
  name: string;
  role: 'product_module' | 'core_infrastructure';
  version: string;
  implementedAs: 'contract_only';
  capabilities: string[];
  requiredAuthMode: 'bearer_token' | 'creator_session' | 'internal_hmac';
}

export const MODULE_CONTRACTS: IntegrationContract[] = [
  {
    id: 'NEXUS_AXIOM',
    name: 'NEXUS AXIOM',
    role: 'product_module',
    version: '1.0.0',
    implementedAs: 'contract_only',
    capabilities: ['chat_events', 'persistent_tasks', 'blender_bridge', 'orbit_track', 'game_hub'],
    requiredAuthMode: 'creator_session',
  },
  {
    id: 'FLOCK',
    name: 'FLOCK',
    role: 'product_module',
    version: '1.0.0',
    implementedAs: 'contract_only',
    capabilities: ['feed_sync', 'community_events', 'cosmetic_ledger'],
    requiredAuthMode: 'bearer_token',
  },
  {
    id: 'KLYRATALK',
    name: 'KlyraTalk',
    role: 'product_module',
    version: '1.0.0',
    implementedAs: 'contract_only',
    capabilities: ['persona_memory', 'conversation_rules'],
    requiredAuthMode: 'bearer_token',
  },
  {
    id: 'VYNTARA',
    name: 'VYNTARA',
    role: 'product_module',
    version: '1.0.0',
    implementedAs: 'contract_only',
    capabilities: ['profile_sync', 'workspace_bridge'],
    requiredAuthMode: 'internal_hmac',
  },
  {
    id: 'SANTRA',
    name: 'SANTRA',
    role: 'product_module',
    version: '1.0.0',
    implementedAs: 'contract_only',
    capabilities: ['workflow_triggers', 'audit_hooks'],
    requiredAuthMode: 'internal_hmac',
  },
  {
    id: 'AUTH_CORE',
    name: 'Sistema de Autenticação',
    role: 'core_infrastructure',
    version: '1.0.0',
    implementedAs: 'contract_only',
    capabilities: ['session_verify', 'rbac_roles', 'token_introspection'],
    requiredAuthMode: 'internal_hmac',
  },
  {
    id: 'MEMORY_CORE',
    name: 'Sistema de Memória',
    role: 'core_infrastructure',
    version: '1.0.0',
    implementedAs: 'contract_only',
    capabilities: ['preference_store', 'project_memory', 'task_checkpoints'],
    requiredAuthMode: 'bearer_token',
  },
  {
    id: 'FILES_CORE',
    name: 'Gerenciamento de Arquivos',
    role: 'core_infrastructure',
    version: '1.0.0',
    implementedAs: 'contract_only',
    capabilities: ['artifact_manifest', 'sha256_integrity'],
    requiredAuthMode: 'bearer_token',
  },
  {
    id: 'AI_CORE',
    name: 'Serviços de Inteligência Artificial',
    role: 'core_infrastructure',
    version: '1.0.0',
    implementedAs: 'contract_only',
    capabilities: ['free_first_router', 'budget_guard', 'abstract_completion'],
    requiredAuthMode: 'bearer_token',
  },
];

export const HandshakeSchema = z.object({
  moduleId: z.enum([
    'NEXUS_AXIOM',
    'FLOCK',
    'KLYRATALK',
    'VYNTARA',
    'SANTRA',
    'AUTH_CORE',
    'MEMORY_CORE',
    'FILES_CORE',
    'AI_CORE',
  ]),
  callerVersion: z.string().trim().min(1).max(32),
  clientOrigin: z.string().trim().max(180).optional(),
});
