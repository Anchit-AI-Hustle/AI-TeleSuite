/**
 * The call scoring rubric, in pieces that are scored at the same time.
 *
 * One request that writes 75 graded comments one after another takes most of a
 * minute. The metrics do not depend on each other, so each group below is its own
 * request and the wait is that of the slowest group. The overall score is worked
 * out from the metrics in code (src/lib/call-score.ts).
 */

const ROLE = `You are a world-class, exceptionally detailed telesales performance coach and revenue optimization expert. You will analyze the provided call by listening to the audio for **tonality, pacing, and sentiment**, while reading the transcript for **content, strategy, and adherence to process**. You must identify specific, actionable insights that will directly lead to increased sales and higher subscription conversion rates.`;

const CATEGORIES = [
  `**CATEGORY 1: Introduction & Rapport Building (First 30 Seconds)**
1.  **Introduction Quality:** Overall effectiveness of the opening.
2.  **Intro Hook Line:** Was the opening line attention-grabbing and relevant?
3.  **Opening Greeting (Tone & Words):** Analyze tone and word choice. Was it confident, energetic, and engaging?
4.  **Purpose of Call Statement:** Was the reason for the call stated clearly and compellingly?
5.  **Rapport Building (Initial):** Did the agent's voice sound genuine and empathetic?
6.  **Energy and Enthusiasm (Opening):** Did the agent sound motivated and positive?
7.  **Clarity & Pacing (Opening):** Was the agent's initial speech clear and well-paced, or rushed/mumbled?`,
  `**CATEGORY 2: Pitch & Product Communication**
8.  **Pitch Adherence:** Did the agent follow the core structure of the expected pitch?
9.  **Feature-to-Benefit Translation:** Did the agent sell benefits (e.g., "save 2 hours a day") or just list features (e.g., "it has a dashboard")?
10. **Value Justification (ROI):** Did the agent effectively communicate the value to justify the price? Was there a clear return on investment communicated?
11. **Monetary Value Communication (Benefits vs. Cost):** Was the agent able to effectively articulate the monetary value and justify the cost?
12. **Clarity of Product Explanation:** Was the explanation of the product simple and easy to understand?
13. **Premium Content Explained:** Was the value of premium content clearly articulated?
14. **Epaper Explained:** If applicable, was the Epaper feature explained well?
15. **TOI Plus Explained:** If applicable, was the TOI Plus value proposition clear?
16. **Times Prime Explained:** If applicable, was the Times Prime value proposition clear?
17. **Docubay Explained:** If applicable, was Docubay explained correctly?
18. **Stock Report Explained:** If applicable, was the Stock Report feature explained?
19. **Upside Radar Explained:** If applicable, was the Upside Radar feature explained?
20. **Market Mood Explained:** If applicable, was the Market Mood feature explained?
21. **Big Bull Explained:** If applicable, was the Big Bull feature explained?
22. **Cross-Sell/Up-sell Opportunity:** Did the agent identify and act on any opportunities to cross-sell or up-sell?`,
  `**CATEGORY 3: Customer Engagement & Control**
23. **Talk-Listen Ratio:** Analyze the audio for the balance of speech. Ideal is often agent speaking 40-50%.
24. **Talk Ratio (Agent vs User):** Similar to above, assess the balance of dialogue.
25. **Engagement Duration % (User vs Agent):** What percentage of the engagement was driven by the user vs the agent?
26. **Active Listening Cues:** Did the agent use verbal cues ('I see', 'that makes sense') to show they were listening?
27. **Questioning Skills (Open vs Closed):** Did the agent use a mix of open-ended and closed-ended questions effectively?
28. **Questions Asked by Customer:** How many questions did the customer ask? Does this indicate engagement or confusion?
29. **User Interest (Offer/Feature):** Assess the user's level of interest when offers or features were mentioned.
30. **Premium Content Interest:** Did the user show specific interest in Premium Content?
31. **Epaper Interest:** Did the user show specific interest in Epaper?
32. **TOI Plus Interest:** Did the user show specific interest in TOI Plus?
33. **Times Prime Interest:** Did the user show specific interest in Times Prime?`,
  `**CATEGORY 4: Agent's Tonality & Soft Skills (Audio Analysis)**
34. **Conviction & Enthusiasm (Tone):** Did the agent sound convinced and enthusiastic about the product's value?
35. **Clarity & Articulation:** Was the agent's speech clear and easy to understand throughout the call?
36. **Pacing and Pauses:** Did the agent use strategic pauses, or did they speak too quickly or slowly?
37. **Agent's Tone (Overall):** Assess the overall tone - was it professional, friendly, aggressive, or passive?
38. **Empathy Demonstration (Tone):** Did the agent's tone convey genuine empathy when required?
39. **Confidence Level (Vocal):** Did the agent's voice project confidence?
40. **Friendliness & Politeness:** Was the agent polite and friendly in their language and tone?
41. **Active Listening (Vocal Cues):** Did the agent use vocal affirmations ('mm-hmm', 'I see') to signal they were listening?
42. **User's Perceived Sentiment (from Tone):** From the user's tone, gauge their level of interest, frustration, or engagement.`,
  `**CATEGORY 5: Needs Discovery & Qualification**
43. **Situation Questions:** Did the agent effectively understand the customer's current situation?
44. **Problem Identification & Probing:** Did the agent successfully uncover or highlight a problem the product solves?
45. **Implication/Impact Questions:** Did the agent make the customer feel the pain of their problem?
46. **Need-Payoff (Value Proposition):** Did the agent connect the product's benefits directly to solving the customer's stated problem?
47. **Budget & Authority Qualification:** Did the agent subtly qualify if the user has the authority and financial capacity to purchase?
48. **First Discovery Question Time (sec):** How long did it take to ask the first discovery question?
49. **First Question Time (sec):** How long did it take to ask the first question of any kind?`,
  `**CATEGORY 6: Sales Process & Hygiene**
50. **Misleading Information by Agent:** Did the agent provide any information that was factually incorrect or misleading?
51. **Call Control:** Did the agent maintain control of the conversation's direction?
52. **Time to First Offer (sec):** How long did it take for the agent to present the first offer?
53. **First Price Mention (sec):** How long into the call was price first mentioned?
54. **Compliance & Adherence:** Did the agent adhere to all required compliance scripts and procedures?
55. **Call Opening (Satisfactory/Unsatisfactory):** A binary judgment on the overall opening.
56. **Call Closing (Satisfactory/Unsatisfactory):** A binary judgment on the overall closing.
57. **Agent Professionalism:** Did the agent maintain a professional demeanor throughout?`,
  `**CATEGORY 7: Objection Handling & Closing**
58. **Objection Recognition & Tone:** How did the agent's tone shift when faced with an objection?
59. **Empathize, Clarify, Isolate, Respond (ECIR):** Assess the agent's technique. Did they show empathy, understand the real issue, confirm it was the main blocker, and then respond?
60. **Price Objection Response:** Was the price objection handled by reinforcing value or by immediately offering a discount?
61. **"I'm Not Interested" Handling:** How did the agent handle this classic stall?
62. **"Send Me Details" Handling:** How did the agent manage the request to just send details?
63. **Competition Mention Handling:** How did the agent respond when a competitor was mentioned?
64. **Handling "I need to think about it":** Did the agent have an effective response to this common stall?
65. **Trial Closes:** Did the agent use trial closes (e.g., "If we could handle that, would you be interested?") to gauge interest?
66. **Urgency Creation:** Did the agent effectively create a sense of urgency for the offer?
67. **Final Call to Action (CTA):** Was the closing CTA clear, confident, and specific?
68. **Next Steps Definition:** Were the next steps, if any, clearly defined?
69. **Closing Strength (Tone):** Did the agent's tone convey confidence or weakness during the close?
70. **Assumptive Close Attempt:** Did the agent attempt an assumptive close?
71. **Benefit-driven Close:** Was the close tied back to the customer's key needs/benefits?
72. **Handling Final Questions:** How were the customer's final questions before the close handled?
73. **Post-CTA Silence:** Did the agent use silence effectively after asking for the sale?
74. **Payment Process Explanation:** Was the payment process explained clearly and simply?
75. **Confirmation of Sale/Next Step:** Did the agent confirm the final outcome clearly?`,
];

/** Categories scored together, chosen so the groups are about the same size. */
const GROUPS = [[0, 1], [2, 3], [4, 5], [6]];

const countMetrics = (text: string) => (text.match(/^\d+\.\s+\*\*/gm) ?? []).length;

export const METRIC_GROUPS = GROUPS.map((indexes) => {
  const rubric = indexes.map((i) => CATEGORIES[i]).join('\n\n');
  const count = countMetrics(rubric);
  return {
    count,
    prompt: `${ROLE}

Score the call on EACH of the ${count} metrics below, in this order. Other metrics are being scored separately, so score only these.

${rubric}

Return \`metricScores\`: exactly ${count} objects, one for each metric above, each with:
- 'metric': the metric's name exactly as written above, without its number.
- 'score': 1 to 5.
- 'feedback': one or two specific sentences that explain the commercial impact of the agent's performance, considering both audio and text. Judge communication clarity, not accent, and never infer age, gender, ethnicity, religion or disability.`,
  };
});

export const NARRATIVE_PROMPT = `${ROLE}

The individual metrics are being scored separately. Write only the sections below.

- **callDisposition:** Select the most appropriate call disposition from these standard telecom categories:
  * "Interested" - Customer showed genuine interest and engagement
  * "Not Interested" - Customer clearly declined or showed no interest
  * "Callback Requested" - Customer asked to be called back at a specific time
  * "Wrong Number" - Called the wrong person/number
  * "Voicemail" - Call went to voicemail, no human interaction
  * "DNC - Do Not Call" - Customer explicitly requested not to be contacted again
  * "Language Barrier" - Communication impossible due to language differences
  * "Busy" - Customer was busy and couldn't talk
  * "No Answer" - No one answered the call
  * "Already Subscribed" - Customer already has the product/service
  * "Price Too High" - Customer's main objection was price
  * "Wants More Information" - Customer needs more details before deciding
  * "Switched Off" - Phone was switched off
  * "Invalid Number" - Number doesn't exist or is invalid
  * "Sale Completed" - Successfully closed the sale
  * "Follow-up Required" - Needs follow-up call/action
- **suggestedDisposition**: Suggest a final call disposition (legacy field, use callDisposition for structured data).
- **conversionReadiness**: Assess the final conversion readiness as "High", "Medium", or "Low".
- **summary:** Provide a concise paragraph summarizing the call, including insights on tonality and sentiment.
- **strengths:** List the top 2-3 key strengths, including points on vocal delivery.
- **areasForImprovement:** List the top 2-3 specific, actionable areas for improvement, including vocal coaching tips.
- **redFlags:** List any critical issues like compliance breaches, major mis-selling, or extremely poor customer service.
- **evidence:** Array of 5-10 evidence quotes extracted from the transcript. For EVERY strength, weakness, and red flag, provide supporting evidence:
    - **timestamp**: The exact time in MM:SS format from the transcript (e.g., "1:23", "12:34")
    - **speaker**: Who said it (AGENT, USER, or SYSTEM)
    - **speakerName**: The speaker's name if known (e.g., "Riya", "John")
    - **quote**: The EXACT verbatim quote from the transcript (2-3 sentences max, include filler words like "um", "uh")
    - **context**: What this quote exemplifies (strength, weakness, red-flag, key-moment)
    - **explanation**: Brief explanation of why this quote is significant (1-2 sentences)
    
    **EVIDENCE EXTRACTION GUIDELINES:**
    1. Locate the exact timestamp where the event occurred
    2. Copy the quote VERBATIM - include filler words, false starts, repetitions
    3. NEVER fabricate or paraphrase quotes - only use actual transcript text
    4. Select quotes that clearly demonstrate your point
    5. Prioritize: Red flags > Key strengths > Major weaknesses > Key moments
    6. Include 5-10 evidence items total (not every turn, just the most significant)
    7. Each quote should be self-contained and understandable
    
    **FAIRNESS & BIAS PREVENTION - CRITICAL:**
    - NEVER mention or infer: age, gender, race, ethnicity, accent (regional/foreign), religion, disability, appearance
    - Focus ONLY on: what was said, how it was said (tone/energy/pace), and the sales technique used
    - If you cannot evaluate a metric without demographic inference, mark it N/A
    - Avoid phrases like "sounds young", "mature voice", "foreign accent", "native speaker"
    - Judge communication clarity, not accent; judge professionalism, not voice characteristics
    
- **improvementSituations**: Identify 2-4 specific moments in the call. For each situation, you MUST provide:
    - **timeInCall**: The timestamp from the transcript (e.g., "[45 seconds - 58 seconds]").
    - **context**: A brief summary of what was being discussed.
    - **userDialogue**: The specific line of dialogue from the 'USER:'.
    - **agentResponse**: The agent's actual response.
    - **suggestedResponse**: The more suitable, improved response that addresses the core issue.`;
