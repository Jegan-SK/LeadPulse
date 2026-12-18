import * as leadService from '../services/leadService.js';

export async function listLeads(req, res) {
  const data = await leadService.listLeads(req.business, req.query);
  res.json(data);
}

export async function createLead(req, res) {
  const lead = await leadService.createLead(req.business.id, req.user.id, req.body);
  res.status(201).json({ lead });
}

export async function getLeadDetail(req, res) {
  const data = await leadService.getLeadDetail(req.business, req.params.id);
  res.json(data);
}

export async function updateLead(req, res) {
  const lead = await leadService.updateLead(req.business.id, req.params.id, req.body);
  res.json({ lead });
}

export async function archiveLead(req, res) {
  const lead = await leadService.setLeadArchived(req.business.id, req.params.id, true);
  res.json({ lead });
}

export async function restoreLead(req, res) {
  const lead = await leadService.setLeadArchived(req.business.id, req.params.id, false);
  res.json({ lead });
}
