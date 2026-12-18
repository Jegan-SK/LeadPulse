import * as interactionService from '../services/interactionService.js';

export async function listInteractions(req, res) {
  const interactions = await interactionService.listInteractionsForLead(
    req.business.id,
    req.params.leadId
  );
  res.json({ interactions });
}

export async function createInteraction(req, res) {
  const interaction = await interactionService.createInteraction(
    req.business.id,
    req.params.leadId,
    req.user.id,
    req.body
  );
  res.status(201).json({ interaction });
}

export async function deleteInteraction(req, res) {
  const result = await interactionService.deleteInteraction(req.business.id, req.params.id);
  res.json(result);
}
