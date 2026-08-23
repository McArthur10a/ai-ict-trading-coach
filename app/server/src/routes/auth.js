const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { asyncHandler } = require('../middleware/asyncHandler');

const router = express.Router();

function signToken(user) {
  return jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '30d' });
}

function toPublicUser(user) {
  return { id: user._id.toString(), email: user.email, name: user.name };
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

router.post('/register', asyncHandler(async (req, res) => {
  const { password, name } = req.body;

  if (!isNonEmptyString(req.body.email)) {
    return res.status(400).json({ error: 'email es requerido' });
  }
  if (!isNonEmptyString(password)) {
    return res.status(400).json({ error: 'password es requerido' });
  }
  if (!isNonEmptyString(name)) {
    return res.status(400).json({ error: 'name es requerido' });
  }

  const email = req.body.email.toLowerCase().trim();

  const existing = await User.findOne({ email });
  if (existing) {
    return res.status(409).json({ error: 'Ese email ya está registrado' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ email, passwordHash, name });

  res.status(201).json({ token: signToken(user), user: toPublicUser(user) });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { password } = req.body;

  if (!isNonEmptyString(req.body.email)) {
    return res.status(400).json({ error: 'email es requerido' });
  }
  if (!isNonEmptyString(password)) {
    return res.status(400).json({ error: 'password es requerido' });
  }

  const email = req.body.email.toLowerCase().trim();

  const user = await User.findOne({ email });
  if (!user) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }

  res.json({ token: signToken(user), user: toPublicUser(user) });
}));

module.exports = router;
