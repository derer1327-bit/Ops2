import {GoogleGenAI, Type} from '@google/genai';
import {selectApprovedKnowledgeArticles} from './kbSelector.ts';
import type {
  KnowledgeArticle,
  Ticket,
  TicketImpact,
  TicketPriority,
  TicketUrgency,
} from '../src/types/opsly.ts';

export {selectApprovedKnowledgeArticles};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface AiSupportAssistantResponse {
  reply: string;
  citedArticleIds: string[];
  suggestedCategory: string;
  suggestedPriority: TicketPriority;
  suggestedImpact: TicketImpact;
  suggestedUrgency: TicketUrgency;
  shouldOfferTicketCreation: boolean;
  draftTicketTitle: string;
  draftTicketSummary: string;
  shouldEscalateHuman: boolean;
}

export async function runItSupportAssistantRag(params: {
  message: string;
  history: Array<{role: 'user' | 'assistant'; text: string}>;
  language: 'en' | 'ar';
  orgName: string;
  requesterName: string;
  approvedArticles: KnowledgeArticle[];
  accessibleTickets: Ticket[];
  categories: string[];
}): Promise<AiSupportAssistantResponse> {
  const ai = getGeminiClient();

  const kbContext = params.approvedArticles.map((a) => ({
    id: a.id,
    title: a.title,
    category: a.category,
    summary: a.summary,
    steps: a.content,
  }));

  // Strictly scoped ticket lookup: ONLY tickets the authenticated user is authorized to read
  const ticketContext = params.accessibleTickets.slice(0, 12).map((t) => ({
    id: t.ticketNumber || t.id,
    subject: t.subject,
    status: t.lifecycleStatus || t.status,
    priority: t.priority,
    slaFlag: t.slaFlag,
    updatedAt: t.updatedAt,
  }));

  const systemInstruction = `You are "IT Support Assistant" for ${params.orgName}'s Enterprise ITSM portal.
Signed-in user: ${params.requesterName}. Respond in ${params.language === 'ar' ? 'Arabic (professional corporate Arabic)' : 'English'}.

STRICT SECURITY & GROUNDING RULES:
1. Base troubleshooting steps strictly on the APPROVED KNOWLEDGE BASE ARTICLES provided below. Cite article IDs (e.g. KB-104) when used.
2. NEVER reveal passwords, secret keys, credentials, or any other employee's private records.
3. NEVER independently approve sensitive access requests (VPN, admin/DB roles, hardware purchases); instruct the user that manager/security approval is required via the Service Catalog.
4. For Ticket Status Lookup: ONLY reference tickets listed in AUTHORIZED ACCESSIBLE TICKETS below. If asked about a ticket not in that list, explain you cannot access unauthorized records.
5. Conversational workflow:
   - Give clear step-by-step troubleshooting from the KB.
   - Ask whether the issue is resolved.
   - If unresolved or the user asks to open a ticket, set shouldOfferTicketCreation=true and provide a clear draftTicketTitle, draftTicketSummary (concise handoff summary for the IT agent), suggestedCategory (from: ${params.categories.join(', ')}), suggestedPriority ('critical'|'high'|'medium'|'low'), suggestedImpact ('enterprise'|'department'|'user'), and suggestedUrgency ('critical'|'high'|'medium'|'low').
   - NEVER claim a ticket has already been created; the UI requires explicit user confirmation first.

APPROVED KNOWLEDGE BASE ARTICLES:
${JSON.stringify(kbContext, null, 2)}

AUTHORIZED ACCESSIBLE TICKETS FOR THIS USER:
${JSON.stringify(ticketContext, null, 2)}`;

  const conversationContents = [
    ...params.history.slice(-8).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{text: m.text}],
    })),
    {
      role: 'user',
      parts: [{text: params.message}],
    },
  ];

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: conversationContents,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: {type: Type.STRING, description: 'Helpful troubleshooting or ticket status response.'},
          citedArticleIds: {
            type: Type.ARRAY,
            items: {type: Type.STRING},
            description: 'IDs of approved KB articles cited.',
          },
          suggestedCategory: {type: Type.STRING},
          suggestedPriority: {type: Type.STRING, enum: ['critical', 'high', 'medium', 'low']},
          suggestedImpact: {type: Type.STRING, enum: ['enterprise', 'department', 'user']},
          suggestedUrgency: {type: Type.STRING, enum: ['critical', 'high', 'medium', 'low']},
          shouldOfferTicketCreation: {type: Type.BOOLEAN},
          draftTicketTitle: {type: Type.STRING},
          draftTicketSummary: {type: Type.STRING},
          shouldEscalateHuman: {type: Type.BOOLEAN},
        },
        required: [
          'reply',
          'citedArticleIds',
          'suggestedCategory',
          'suggestedPriority',
          'suggestedImpact',
          'suggestedUrgency',
          'shouldOfferTicketCreation',
          'draftTicketTitle',
          'draftTicketSummary',
          'shouldEscalateHuman',
        ],
      },
    },
  });

  const text = (response.text || '{}').trim();
  const parsed = JSON.parse(text) as Partial<AiSupportAssistantResponse>;

  const validArticleIds = new Set(params.approvedArticles.map((a) => a.id));

  return {
    reply: parsed.reply || 'Please review the knowledge base steps or confirm if you want to create an incident ticket.',
    citedArticleIds: Array.isArray(parsed.citedArticleIds)
      ? parsed.citedArticleIds.filter((id) => validArticleIds.has(id))
      : [],
    suggestedCategory: parsed.suggestedCategory || params.categories[0] || 'General Support',
    suggestedPriority:
      parsed.suggestedPriority === 'critical' ||
      parsed.suggestedPriority === 'high' ||
      parsed.suggestedPriority === 'medium' ||
      parsed.suggestedPriority === 'low'
        ? parsed.suggestedPriority
        : 'medium',
    suggestedImpact:
      parsed.suggestedImpact === 'enterprise' ||
      parsed.suggestedImpact === 'department' ||
      parsed.suggestedImpact === 'user'
        ? parsed.suggestedImpact
        : 'user',
    suggestedUrgency:
      parsed.suggestedUrgency === 'critical' ||
      parsed.suggestedUrgency === 'high' ||
      parsed.suggestedUrgency === 'medium' ||
      parsed.suggestedUrgency === 'low'
        ? parsed.suggestedUrgency
        : 'medium',
    shouldOfferTicketCreation: Boolean(parsed.shouldOfferTicketCreation),
    draftTicketTitle: parsed.draftTicketTitle || params.message.slice(0, 100),
    draftTicketSummary: parsed.draftTicketSummary || params.message,
    shouldEscalateHuman: Boolean(parsed.shouldEscalateHuman),
  };
}
