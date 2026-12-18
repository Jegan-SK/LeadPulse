import * as radarService from '../services/radarService.js';

export async function getRadar(req, res) {
  const data = await radarService.getRadarEntries(req.business, req.query);
  res.json(data);
}
