import * as authService from '../services/authService.js';

export async function register(req, res) {
  const result = await authService.registerUser(req.body);
  res.status(201).json(result);
}

export async function login(req, res) {
  const result = await authService.loginUser(req.body);
  res.json(result);
}

export async function me(req, res) {
  const result = await authService.getCurrentUserContext(req.user.id, req.business);
  res.json(result);
}
