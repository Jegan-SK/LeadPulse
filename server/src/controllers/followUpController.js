import * as followUpService from '../services/followUpService.js';

export async function listFollowUps(req, res) {
  const follow_ups = await followUpService.listFollowUps(req.business.id, req.query);
  res.json({ follow_ups });
}

export async function createFollowUp(req, res) {
  const follow_up = await followUpService.createFollowUp(
    req.business.id,
    req.user.id,
    req.body
  );
  res.status(201).json({ follow_up });
}

export async function updateFollowUp(req, res) {
  const follow_up = await followUpService.updateFollowUp(
    req.business.id,
    req.params.id,
    req.body
  );
  res.json({ follow_up });
}

export async function completeFollowUp(req, res) {
  const result = await followUpService.completeFollowUp(
    req.business.id,
    req.params.id,
    req.user.id,
    req.body
  );
  res.json(result);
}

export async function cancelFollowUp(req, res) {
  const follow_up = await followUpService.cancelFollowUp(
    req.business.id,
    req.params.id,
    req.body
  );
  res.json({ follow_up });
}
