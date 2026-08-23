require('dotenv').config();
const { createApp } = require('./app');
const { connectDB } = require('./db');
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function main() {
  await connectDB(process.env.MONGODB_URI);

  const app = createApp();
  app.locals.aiClient = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

  const port = process.env.PORT || 4000;
  app.listen(port, () => {
    console.log(`trading-coach-server listening on port ${port}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
