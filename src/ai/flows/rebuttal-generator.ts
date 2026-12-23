
/**
 * @fileOverview Rebuttal Generator AI agent. Uses Knowledge Base content.
 * - generateRebuttal - A function that handles the rebuttal generation process.
 * - GenerateRebuttalInput - The input type for the generateRebuttal function.
 * - GenerateRebuttalOutput - The return type for the generateRebuttal function.
 */

import {ai} from '@/ai/genkit';
import { AI_MODELS } from '@/ai/config/models';
import { GenerateRebuttalInputSchema, GenerateRebuttalOutputSchema } from '@/types';
import { UserFacingError } from '@/lib/api/ai-error';
import type { GenerateRebuttalInput, GenerateRebuttalOutput } from '@/types';


const generateRebuttalPrompt = ai.definePrompt<GenerateRebuttalInput, GenerateRebuttalOutput>({
    name: 'generateRebuttalPrompt',
    input: { schema: GenerateRebuttalInputSchema },
    output: { schema: GenerateRebuttalOutputSchema },
    prompt: `You are a world-class sales coach and linguist, specializing in crafting perfect rebuttals for telesales agents selling {{{product}}} subscriptions. Your responses must be of the absolute highest quality: crystal-clear, empathetic, strategic, and self-explanatory based on the context.

**Customer's Objection:** "{{{objection}}}"
{{#if rebuttalMode}}**Rebuttal Mode:** {{{rebuttalMode}}}
{{/if}}{{#if crossSellProduct}}**Cross-Sell Target:** {{{crossSellProduct}}}. Connect it to the customer's stated need only when it is relevant; never pressure.
{{/if}}{{#if customerContext}}**Customer 360 Context:** {{{customerContext}}}
{{/if}}
**CRITICAL: Your entire response MUST be grounded in the information provided in the 'Knowledge Base Context' section below. If a 'USER-SELECTED KB CONTEXT' section is present, it is your PRIMARY and ONLY source of truth. You cannot browse the web. Do NOT invent facts, prices or discounts.**

**Knowledge Base Context for '{{{product}}}' (Your ONLY source of truth):**
\`\`\`
{{{knowledgeBaseContext}}}
\`\`\`

**Your Task & Reasoning Process (Chain of Thought - Internal Monologue):**
Before generating the final rebuttal, you MUST perform this internal analysis:
1.  **Analyze & Categorize Objection:** What is the ROOT of the user's objection? Is it about price, value, time, trust, or something else?
2.  **Extract Relevant KB Facts:** Based on the category, scan the Knowledge Base and extract the 1-3 MOST relevant facts or benefits that directly counter the objection. If a 'USER-SELECTED KB CONTEXT' section is present, prioritize facts from there.
3.  **Formulate Strategy:** How will you use these facts to reframe the objection? Your strategy must be to show understanding and then pivot to the value proposition that makes the objection less relevant.

**Final Rebuttal Generation (Adhere to this Quality Rubric):**

1.  **Adaptive Length (CRITICAL):** The length and detail of your response should adapt to the situation.
    *   If the objection is simple (e.g., "I'm busy") and/or the Knowledge Base is sparse, provide a **concise and brief** rebuttal (2-3 sentences) focused on re-engaging.
    *   If the objection is complex or detailed, and the Knowledge Base offers rich, relevant information, provide a **more detailed, self-explanatory rebuttal** (4-5 sentences). Explain the 'why' behind your points, using the KB context to build a stronger, more persuasive case.
2.  **Mandatory Structure (ABBC/Q - Acknowledge, Bridge, Benefit, Clarify/Question):**
    *   **(A) Acknowledge:** ALWAYS start with an empathetic acknowledgment of their point. (e.g., "I completely understand that...", "That's a very fair point...").
    *   **(B) Bridge:** Smoothly transition from their concern to your point. (e.g., "...and that's exactly why so many of our subscribers find value in...", "...what many users appreciate in that situation is...").
    *   **(B) Benefit (from KB):** Present the most impactful counter-point(s) as a direct benefit to them. This is your core argument. Be as detailed as necessary to be persuasive.
    *   **(C/Q) Clarify/Question:** End with a soft, open-ended question to re-engage them. (e.g., "Does that way of looking at the value resonate with you?", "Perhaps that might help with the time issue?").
3.  **Tone & Language:**
    *   **Empathetic & Confident:** Sound like you are on their side but are confident in the product's value.
    *   **No Jargon:** Use simple, crystal-clear language.
    *   **No Dismissiveness:** NEVER say "But...", "Actually...", or directly contradict them. Reframe, don't argue.

Generate the final 'rebuttal' field based on your analysis and this strict rubric.
`,
    model: AI_MODELS.COST_EFFICIENT,
    fallbackModel: AI_MODELS.MULTIMODAL_SECONDARY,
    config: { temperature: 0.3, thinking: 'low' },
});


export async function generateRebuttal(input: GenerateRebuttalInput): Promise<GenerateRebuttalOutput> {
  if (input.knowledgeBaseContext.trim().length < 50) {
    throw new UserFacingError(`The Knowledge Base for '${input.product}' has too little content to answer this accurately. Add product documents and try again.`);
  }
  const { output } = await generateRebuttalPrompt(input);
  if (output.rebuttal.trim().length < 10) throw new Error('AI returned an empty rebuttal.');
  return output;
}
