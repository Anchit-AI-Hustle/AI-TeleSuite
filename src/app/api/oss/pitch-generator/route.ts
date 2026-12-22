import { NextRequest, NextResponse } from 'next/server';
import { GeneratePitchInputSchema, GeneratePitchOutputSchema } from '@/types';
import type { GeneratePitchInput, GeneratePitchOutput } from '@/types';
import { readJson } from '@/lib/api/request';
import { requireAuthSession } from '@/lib/auth/require-auth';

const DEFAULT_OLLAMA_ENDPOINT = process.env.OLLAMA_ENDPOINT || 'http://localhost:11434';
const DEFAULT_OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama2';

async function callOllama(prompt: string) {
  const endpoint = `${DEFAULT_OLLAMA_ENDPOINT.replace(/\/$/, '')}/api/generate`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: DEFAULT_OLLAMA_MODEL,
      prompt,
      stream: false,
      options: {
        temperature: 0.7,
        top_p: 0.95,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Ollama request failed (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const raw = data?.response ?? '';
  return String(raw).trim();
}

function buildPrompt(input: GeneratePitchInput): string {
  return `You are an expert sales copywriter. Generate a JSON object that matches the schema below using ONLY the information provided.

Required JSON schema:
{
  "pitchTitle": string,
  "warmIntroduction": string,
  "personalizedHook": string,
  "productExplanation": string,
  "keyBenefitsAndBundles": string,
  "discountOrDealExplanation": string,
  "objectionHandlingPreviews": string,
  "finalCallToAction": string,
  "fullPitchScript": string,
  "estimatedDuration": string
}

Guidelines:
- Keep voice conversational, natural, and tailored to telesales calls.
- Reference the customer cohort and any offer information when relevant.
- Never invent prices, offers or product facts. If a value is unknown, say what the agent should confirm.
- fullPitchScript is the whole call as one script; estimatedDuration is its speaking time, e.g. "2 minutes".

Context:
- Product: ${input.product}
- Brand Name: ${input.brandName || 'Not provided'}
- Customer Cohort: ${input.customerCohort || 'General audience'}
- Sales Plan: ${input.salesPlan || 'Standard'}
- Offer: ${input.offer || 'No explicit offer'}
- Agent Name: ${input.agentName || 'The caller'}
- Customer Name: ${input.userName || 'the customer'}
- Knowledge Base Context:
${input.knowledgeBaseContext || 'No KB context provided'}

Respond ONLY with minified JSON object matching the schema.`;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;
  const payload = await readJson(req);
  if (!payload.ok) return payload.response;
  try {
    const parsed = GeneratePitchInputSchema.safeParse(payload.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const prompt = buildPrompt(parsed.data);
    const rawResponse = await callOllama(prompt);

    let candidate: GeneratePitchOutput | null = null;
    try {
      const firstCurly = rawResponse.indexOf('{');
      const lastCurly = rawResponse.lastIndexOf('}');
      const jsonSlice = firstCurly >= 0 && lastCurly > firstCurly
        ? rawResponse.slice(firstCurly, lastCurly + 1)
        : rawResponse;
      candidate = JSON.parse(jsonSlice);
    } catch (error) {
      console.warn('Failed to parse Ollama JSON response', error);
    }

    // One reply pasted into every field is not a pitch, so a bad reply is an error.
    const validated = GeneratePitchOutputSchema.safeParse(candidate);
    if (!validated.success) {
      return NextResponse.json({ error: 'The model did not return a usable pitch. Please try again.' }, { status: 502 });
    }

    return NextResponse.json(validated.data);
  } catch (error) {
    console.error('oss/pitch-generator failed:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'The self-hosted model server could not be reached. Use the standard version, or start that server.' },
      { status: 503 }
    );
  }
}
