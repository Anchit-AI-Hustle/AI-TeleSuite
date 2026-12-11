import { ai } from '@/ai/genkit';
import { AI_MODELS } from '@/ai/config/models';

type TaskType = 'DATA_ANALYSIS' | 'IMAGE_GEN' | 'FAST_CHAT' | 'REASONING';

const MODEL_PRIORITY: Record<TaskType, string[]> = {
  DATA_ANALYSIS: [AI_MODELS.MULTIMODAL_PRIMARY, AI_MODELS.MULTIMODAL_SECONDARY],
  IMAGE_GEN: [AI_MODELS.MULTIMODAL_PRIMARY],
  FAST_CHAT: [AI_MODELS.COST_EFFICIENT, AI_MODELS.BASIC_TEXT],
  REASONING: [AI_MODELS.MULTIMODAL_PRIMARY, AI_MODELS.COST_EFFICIENT],
};

export async function cascadedGenerate(prompt: string, task: TaskType) {
  const models = MODEL_PRIORITY[task];
  let lastError: unknown;

  for (const modelId of models) {
    try {
      console.log(`[CascadedLoop] Attempting task with: ${modelId}`);
      const response = await ai.generate<string>({
        model: modelId,
        prompt,
      });
      return response.output;
    } catch (err) {
      console.warn(`[CascadedLoop] ${modelId} failed, falling back...`);
      lastError = err;
    }
  }
  throw new Error(`All models failed: ${lastError}`);
}
