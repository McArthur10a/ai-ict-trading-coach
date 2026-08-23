const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth');
const tradesRoutes = require('./routes/trades');

function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/trades', tradesRoutes);

  // Global error handler
  app.use((err, req, res, next) => {
    console.error('[error]', req.method, req.originalUrl, err);
    if (err.code === 11000) return res.status(409).json({ error: 'Ese email ya está registrado' });
    if (err.name === 'ValidationError') return res.status(400).json({ error: err.message });
    if (err.name === 'CastError') return res.status(404).json({ error: 'Recurso no encontrado' });
    res.status(err.status || err.statusCode || 500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

module.exports = { createApp };
