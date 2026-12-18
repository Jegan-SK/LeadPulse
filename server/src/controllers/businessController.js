import * as businessService from '../services/businessService.js';

export async function getBusiness(req, res) {
  const business = await businessService.getBusinessWithCounts(req.business.id);
  res.json({ business });
}

export async function createBusiness(req, res) {
  const business = await businessService.createBusinessForUser(req.user.id, req.body);
  res.status(201).json({ business });
}

export async function updateBusiness(req, res) {
  const business = await businessService.updateBusinessProfile(req.business.id, req.body);
  res.json({ business });
}

export async function deleteDemoData(req, res) {
  const result = await businessService.deleteDemoDataForBusiness(req.business.id);
  res.json(result);
}
