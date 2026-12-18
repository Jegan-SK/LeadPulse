import * as dashboardService from '../services/dashboardService.js';
import * as analyticsService from '../services/analyticsService.js';

export async function getOverview(req, res) {
  const overview = await dashboardService.getDashboardOverview(req.business);
  res.json(overview);
}

export async function getAnalytics(req, res) {
  const scope = ['all', 'real', 'demo'].includes(req.query.scope) ? req.query.scope : 'all';
  const analytics = await analyticsService.getAnalytics(req.business.id, scope);
  res.json(analytics);
}
