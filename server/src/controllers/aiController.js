import * as aiService from '../services/aiService.js';

export async function getStatus(_req, res) {
  res.json(aiService.getAiStatus());
}

export async function listInsights(req, res) {
  const insights = await aiService.listBusinessInsights(req.business.id, req.query);
  res.json({ insights });
}

export async function analyzeLead(req, res) {
  const insight = await aiService.analyzeLeadWithAi(
    req.business,
    req.params.leadId,
    req.user.id
  );
  res.status(201).json({ insight });
}

export async function generateDraft(req, res) {
  const insight = await aiService.generateFollowUpDraft(
    req.business,
    req.params.leadId,
    req.user.id,
    req.body
  );
  res.status(201).json({ insight });
}

export async function recordSent(req, res) {
  const interaction = await aiService.recordSentFollowUpMessage(
    req.business.id,
    req.params.leadId,
    req.user.id,
    req.body
  );
  res.status(201).json({ interaction });
}
