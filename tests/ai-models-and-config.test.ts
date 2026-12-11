import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AI_MODELS } from '../src/ai/config/models.ts';

describe('AI Model Configuration', () => {
  it('uses valid, active Gemini Flash models with a distinct fallback', () => {
    assert.ok(AI_MODELS.MULTIMODAL_PRIMARY.startsWith('gemini-2.'));
    assert.ok(AI_MODELS.COST_EFFICIENT.startsWith('gemini-2.'));
    assert.ok(AI_MODELS.MULTIMODAL_SECONDARY.startsWith('gemini-2.'));
    assert.notEqual(AI_MODELS.MULTIMODAL_PRIMARY, 'gemini-3.8-flash');
    assert.notEqual(AI_MODELS.MULTIMODAL_PRIMARY, AI_MODELS.MULTIMODAL_SECONDARY);
  });
});
