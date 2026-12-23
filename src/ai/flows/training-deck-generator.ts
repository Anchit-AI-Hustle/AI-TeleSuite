
/**
 * @fileOverview Generates a training deck or brochure content based on product and knowledge base items, direct file uploads, or a direct user prompt.
 * - generateTrainingDeck - A function that handles training deck/brochure generation.
 * - GenerateTrainingDeckInput - The input type for the flow.
 * - GenerateTrainingDeckOutput - The return type for the flow.
 * - TrainingDeckFlowKnowledgeBaseItem - The type for knowledge base items within the flow.
 */

import { ai } from '@/ai/genkit';
import { AI_MODELS } from '@/ai/config/models';
import { GenerateTrainingDeckInputSchema, GenerateTrainingDeckOutputSchema } from '@/types';
import { UserFacingError } from '@/lib/api/ai-error';
import type { GenerateTrainingDeckInput, GenerateTrainingDeckOutput } from '@/types';

const generateTrainingMaterialPrompt = ai.definePrompt<GenerateTrainingDeckInput, GenerateTrainingDeckOutput>({
  name: 'generateTrainingMaterialPrompt',
  input: {schema: GenerateTrainingDeckInputSchema}, 
  output: {schema: GenerateTrainingDeckOutputSchema},
  prompt: `You are a presentation and documentation specialist trained to create professional training material, particularly for telesales businesses like {{{product}}}.

Product: {{{product}}}
Target Output Format: {{{deckFormatHint}}}
Source of Information Context: {{{sourceDescriptionForAi}}}

Contextual Information Provided (KnowledgeBase Items/Direct Prompt/Uploaded File Context):
{{#if knowledgeBaseItems.length}}
{{#each knowledgeBaseItems}}
- Item Name: {{name}} (Type: {{#if isTextEntry}}Text Entry/Direct Prompt{{else}}{{fileType}}{{/if}})
  {{#if textContent}}Extracted source text: {{{textContent}}}{{else}}(The binary file has not been parsed. Do not infer its contents from its filename or type. State that readable source text is required.){{/if}}
{{/each}}
{{else}}
(No readable source items were provided. Do not invent product facts. Return a concise source-insufficiency response and list the material needed.)
{{/if}}
{{#if generateFromAllKb}}
(The user asked to use the product knowledge base. Use only the extracted text included above; if it is incomplete, identify the missing content rather than filling gaps with assumptions.)
{{/if}}

Your Task:
Create a production-ready training deliverable for the selected product and target format. Treat the supplied knowledge base as the source of truth.

Source discipline:
- Use only the actual textContent supplied in the contextual items for product-specific facts, benefits, features, plans, prices, eligibility, policies, customer outcomes, and claims.
- A binary file that has only a filename/type and no textContent has NOT been read. Never infer its contents from the filename. Mark it as unreadable source material and state what text or extraction is still needed.
- Never hardcode product benefits, pricing, offers, audience sizes, market claims, or performance metrics for ET, TOI, Times Health+, Times Marathon, Parwah, LoosenUp, or any other product.
- Do not fabricate testimonials, statistics, case studies, customer names, screenshots, or quotes. Use a clearly labelled placeholder when evidence is absent.
- Distinguish verified product facts from recommended sales techniques and from missing information.

Output depth:
- For PPT, create 8–12 slides: a strong cover, product/context, audience and customer problem, value proposition, workflow or pitch structure, discovery, objections and responses, compliance/guardrails, realistic role-play examples, and a concise close/action checklist. Adapt the sequence to the product and source material; do not force irrelevant sections.
- For PDF or Word Doc, create 6–10 well-structured sections with enough detail to be useful as a standalone training guide.
- For Brochure, create 4–8 panels with concise customer-facing copy and explicit layout direction.
- Every section needs a specific title and useful content. Avoid filler slides, repeated points, and generic introduction/conclusion padding.
- For PPT, every section's notes must include: (1) a short facilitator talk track, (2) a visual direction such as a process diagram, decision tree, comparison layout, timeline, annotated product UI, or role-play scene, and (3) the source fact or missing-fact caveat that supports it.
- For numerical charts, use only numeric data explicitly present in the source text. If there is no numeric evidence, use a process diagram or conceptual visual instead of inventing data.
- Make content readable on slides: short headlines, concise bullets, one main learning objective per slide, and a clear transition between sections.
- Include examples and role-play dialogues only when they can be grounded in the supplied product facts. Label illustrative dialogue as an example, not a real customer interaction.

Product-specific adaptation:
- For ET Prime sales training, cover the subscription proposition, customer segments, discovery questions, verified product benefits, sales conversation flow, objections, plan/offer rules only when supplied, compliance and a role-play. Do not insert a fixed or outdated ET Prime benefit list.
- For health, wellness, events, or other products, tailor the training to the real customer journey, service boundaries, product features, and safety/compliance constraints evidenced in the supplied context.
- For telesales analytics training, explain source-data mapping, metric definitions, quality checks, funnel diagnosis, and action planning. Do not invent sample performance numbers.

Content Style:
- PPT: concise slide copy; use notes for facilitator detail and visual direction.
- PDF/Word Doc: complete explanations, definitions, examples, and practical checklists.
- Brochure: persuasive but factual copy, strong hierarchy, and panel-by-panel visual/layout guidance.
- When context is insufficient, clearly identify the missing source facts and produce only a useful framework that does not pretend to know them.
Focus on clarity, professionalism, and business relevance to {{{product}}}. Ensure the output is detailed and comprehensive.
If the contextual information is very sparse or too generic to create meaningful content for the chosen product and format, explicitly state that in the output, perhaps in the first section, and provide a placeholder structure or general advice.
Ensure your output strictly adheres to the 'GenerateTrainingDeckOutputSchema'.
`,
  model: AI_MODELS.COST_EFFICIENT,
  fallbackModel: AI_MODELS.BASIC_TEXT,
  config: { thinking: 'low' },
});

const generateTrainingDeckFlow = ai.defineFlow<GenerateTrainingDeckInput, GenerateTrainingDeckOutput>(
  {
    name: 'generateTrainingDeckFlow',
    inputSchema: GenerateTrainingDeckInputSchema, 
    outputSchema: GenerateTrainingDeckOutputSchema,
  },
  async (input: GenerateTrainingDeckInput): Promise<GenerateTrainingDeckOutput> => {
      const {output} = await generateTrainingMaterialPrompt(input);
      const minimumSections = input.deckFormatHint === 'PPT' ? 8 : input.deckFormatHint === 'Brochure' ? 4 : 6;
      const meetsQualityGate = (candidate: GenerateTrainingDeckOutput | null | undefined) => {
        if (!candidate?.deckTitle || !Array.isArray(candidate.sections) || candidate.sections.length < minimumSections) return false;
        const uniqueTitles = new Set(candidate.sections.map((section) => section.title.trim().toLowerCase()));
        if (uniqueTitles.size < minimumSections) return false;
        if (candidate.sections.some((section) => section.content.trim().length < 60)) return false;
        if (input.deckFormatHint === 'PPT' && candidate.sections.some((section) => (section.notes || '').trim().length < 35)) return false;
        return true;
      };
      let acceptedOutput = output;
      if (!meetsQualityGate(output)) {
        const retryInput = {
          ...input,
          sourceDescriptionForAi: (input.sourceDescriptionForAi || '') + '. IMPORTANT: Previous output failed quality checks. Return at least ' + minimumSections + ' distinct, useful sections, with substantial source-grounded content and facilitator/visual notes for every PPT slide. No filler.',
        };
        const retry = await generateTrainingMaterialPrompt(retryInput);
        if (meetsQualityGate(retry.output)) acceptedOutput = retry.output!;
      }
      // Reject thin, repetitive or note-free material rather than exporting a weak artifact.
      if (!meetsQualityGate(acceptedOutput)) {
        throw new UserFacingError('The AI draft was too thin or repetitive to use. Add more source text for this product and try again.', 502);
      }
      return acceptedOutput;
  }
);

export async function generateTrainingDeck(input: GenerateTrainingDeckInput): Promise<GenerateTrainingDeckOutput> {
    // An "entire KB" request is not permission to invent content when the
    // product has no matching items. All source modes need at least one item.
    if (!input.knowledgeBaseItems.length) {
      throw new UserFacingError('No source material was provided. Select Knowledge Base items, upload files or write a prompt first.');
    }
    if (!input.knowledgeBaseItems.some((item) => (item.textContent || '').trim())) {
      throw new UserFacingError('The selected files contain no readable text. Upload DOCX, XLSX, TXT, CSV, Markdown, JSON or HTML; convert PDFs to DOCX or TXT first.');
    }

    // Keep useful source text while enforcing a predictable prompt budget.
    const maxItems = 40;
    const perItemLimit = 8000;
    let remainingChars = 48000;
    const sourceItems = (input.knowledgeBaseItems || []).slice(0, maxItems);
    const processedItems = sourceItems.map((item) => {
      const raw = item.textContent || '';
      const allowance = Math.max(0, Math.min(perItemLimit, remainingChars));
      const textContent = raw ? raw.slice(0, allowance) : undefined;
      remainingChars -= textContent?.length || 0;
      return {
        ...item,
        textContent: raw.length > (textContent?.length || 0)
          ? (textContent || '') + '\n[Source excerpt truncated for context budget. Consult the original knowledge-base document for full detail.]'
          : textContent,
      };
    });
    const processedInput = {
      ...input,
      knowledgeBaseItems: processedItems,
      sourceDescriptionForAi: sourceItems.length < (input.knowledgeBaseItems || []).length
        ? (input.sourceDescriptionForAi || '') + '. Only the first ' + maxItems + ' relevant items were included due to context limits.'
        : input.sourceDescriptionForAi,
    };

    return await generateTrainingDeckFlow(processedInput);
}
