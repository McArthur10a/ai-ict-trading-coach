const mongoose = require('mongoose');

const chatMessageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    text: { type: String, required: true },
    ts: { type: Date, default: Date.now },
  },
  { _id: false }
);

const checklistSchema = new mongoose.Schema(
  {
    dailyBias: { type: String, enum: ['bullish', 'bearish'] },
    keyLevels: { type: String },
    pdArray: { type: String, enum: ['CISD', 'OB', 'FVG', 'IFVG', 'FIBO OTE', 'WICK CE', 'MMXM'] },
    sweepLiquidez: { type: Boolean },
    secuenciaReversion: { type: String },
    entradaOTE: { type: Boolean },
    confluencias: { type: Number },
    premiumDescuento: { type: Boolean },
    smt: { type: Boolean },
    fomo: { type: Boolean },
  },
  { _id: false }
);

const tradeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mercado: { type: String, required: true },
    direccion: { type: String, enum: ['LONG', 'SHORT'], required: true },
    fecha: { type: String, required: true },
    sesion: { type: String, required: true },
    checklist: { type: checklistSchema, default: () => ({}) },
    score: { type: Number },
    estado: { type: String, enum: ['en_progreso', 'aprobado', 'rechazado'], default: 'en_progreso' },
    resultado: { type: String },
    emocion: { type: String, enum: ['confiado', 'temeroso', 'ansioso', 'impulsivo'] },
    chatLog: { type: [chatMessageSchema], default: [] },
  },
  { timestamps: true, minimize: false }
);

module.exports = mongoose.model('Trade', tradeSchema);
