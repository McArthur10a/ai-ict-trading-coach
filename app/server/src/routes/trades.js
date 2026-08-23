const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/asyncHandler');
const Trade = require('../models/Trade');
const { getNextField, validateFieldWrite } = require('../services/checklistFlow');
const { computeScore } = require('../services/scoreEngine');
const { getCoachReply } = require('../services/claudeClient');
const { PLAN_RULES_TEXT } = require('../services/planRules');

const router = express.Router();

const EMOCIONES_VALIDAS = ['confiado', 'temeroso', 'ansioso', 'impulsivo'];

async function finalizeIfComplete(trade, userId) {
  if (trade.estado !== 'en_progreso') return;
  if (getNextField(trade.checklist.toObject()) !== null) return;
  const tradesHoyDelUsuario = await Trade.countDocuments({
    userId,
    fecha: trade.fecha,
    estado: { $in: ['aprobado', 'rechazado'] },
    _id: { $ne: trade._id },
  });
  const { score, estado } = computeScore(trade.checklist.toObject(), tradesHoyDelUsuario);
  trade.score = score;
  trade.estado = estado;
}

router.use(requireAuth);

router.post('/', asyncHandler(async (req, res) => {
  const { mercado, direccion, fecha, sesion } = req.body;

  const trade = await Trade.create({
    userId: req.user.id,
    mercado,
    direccion,
    fecha,
    sesion,
  });

  res.status(201).json({ trade });
}));

router.get('/', asyncHandler(async (req, res) => {
  const trades = await Trade.find({ userId: req.user.id }).sort({ createdAt: -1 });
  res.json({ trades });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const trade = await Trade.findOne({ _id: req.params.id, userId: req.user.id });
  if (!trade) {
    return res.status(404).json({ error: 'Trade no encontrado' });
  }
  res.json({ trade });
}));

router.patch('/:id/checklist', asyncHandler(async (req, res) => {
  const trade = await Trade.findOne({ _id: req.params.id, userId: req.user.id });
  if (!trade) {
    return res.status(404).json({ error: 'Trade no encontrado' });
  }

  const { field, value } = req.body;

  try {
    validateFieldWrite(trade.checklist.toObject(), field, value);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  trade.checklist[field] = value;

  await finalizeIfComplete(trade, req.user.id);

  await trade.save();
  res.json({ trade });
}));

router.post('/:id/chat', asyncHandler(async (req, res) => {
  const trade = await Trade.findOne({ _id: req.params.id, userId: req.user.id });
  if (!trade) {
    return res.status(404).json({ error: 'Trade no encontrado' });
  }

  const { message } = req.body;

  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'El mensaje no puede estar vacío' });
  }

  trade.chatLog.push({ role: 'user', text: message, ts: new Date() });

  const nextField = getNextField(trade.checklist.toObject());
  let coachText;

  try {
    const { toolCall, text } = await getCoachReply({
      aiClient: req.app.locals.aiClient,
      nextField,
      userMessage: message,
      planRules: PLAN_RULES_TEXT,
    });

    if (toolCall) {
      validateFieldWrite(trade.checklist.toObject(), toolCall.field, toolCall.value);
      trade.checklist[toolCall.field] = toolCall.value;
    }

    coachText = text || '¿Puedes confirmar tu respuesta?';
  } catch (err) {
    console.error('[chat] coach turn failed:', err);
    coachText = 'El coach no pudo responder, tu progreso se guardó igual. Intenta de nuevo.';
  }

  trade.chatLog.push({ role: 'assistant', text: coachText, ts: new Date() });

  await finalizeIfComplete(trade, req.user.id);

  await trade.save();
  res.json({ trade, coachText });
}));

router.patch('/:id/close', asyncHandler(async (req, res) => {
  const trade = await Trade.findOne({ _id: req.params.id, userId: req.user.id });
  if (!trade) {
    return res.status(404).json({ error: 'Trade no encontrado' });
  }

  if (trade.estado === 'en_progreso') {
    return res.status(400).json({ error: 'No se puede cerrar un trade cuyo checklist aún está en progreso' });
  }

  const { resultado, emocion } = req.body;
  if (!EMOCIONES_VALIDAS.includes(emocion)) {
    return res.status(400).json({ error: `emocion inválida: ${emocion}` });
  }

  trade.resultado = resultado;
  trade.emocion = emocion;
  await trade.save();

  res.json({ trade });
}));

module.exports = router;
