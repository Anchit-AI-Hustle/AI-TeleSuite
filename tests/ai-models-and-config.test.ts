import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AI_MODELS } from '../src/ai/config/models.ts';

describe('AI Model Configuration', () => {
  it('uses valid, active Gemini Flash models with a distinct fallback', () => {
    assert.match(AI_MODELS.MULTIMODAL_PRIMARY, /^gemini-(?:2\.0|2\.5|3\.)/);
    assert.match(AI_MODELS.COST_EFFICIENT, /^gemini-(?:2\.0|2\.5|3\.)/);
    assert.match(AI_MODELS.MULTIMODAL_SECONDARY, /^gemini-(?:2\.0|2\.5|3\.)/);
    assert.notEqual(AI_MODELS.MULTIMODAL_PRIMARY, 'gemini-3.8-flash');
    assert.notEqual(AI_MODELS.MULTIMODAL_PRIMARY, AI_MODELS.MULTIMODAL_SECONDARY);
  });
});
