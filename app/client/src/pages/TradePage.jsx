import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getTrade, patchChecklist, sendChatMessage, closeTrade } from '../api/trades';
import ChecklistPanel, { getNextField } from '../components/ChecklistPanel';
import ChatPanel from '../components/ChatPanel';
import ManualEditPanel from '../components/ManualEditPanel';
import CloseTradeForm from '../components/CloseTradeForm';
import TradeStatusBadge from '../components/TradeStatusBadge';

function TradePage() {
  const { id } = useParams();
  const [trade, setTrade] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTrade(id)
      .then((data) => setTrade(data.trade))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleSend(message) {
    const { trade: updated } = await sendChatMessage(id, message);
    setTrade(updated);
  }

  async function handleManualSave(field, value) {
    const { trade: updated } = await patchChecklist(id, field, value);
    setTrade(updated);
  }

  async function handleClose({ resultado, emocion }) {
    const { trade: updated } = await closeTrade(id, { resultado, emocion });
    setTrade(updated);
  }

  if (loading) return <p className="p-8 text-slate-400">Cargando...</p>;
  if (error) return <p className="p-8 text-accent-red">{error}</p>;
  if (!trade) return null;

  const inProgress = trade.estado === 'en_progreso';
  const needsClose = !inProgress && (trade.resultado === undefined || trade.resultado === null);
  const nextField = getNextField(trade.checklist);

  return (
    <div className="min-h-screen p-8">
      <Link to="/trades" className="text-slate-400 text-sm mb-4 inline-block">← Volver al journal</Link>
      <div className="flex items-center gap-3 mb-6">
        <h1 className="text-2xl font-mono text-accent-green">
          {trade.mercado} {trade.direccion}
        </h1>
        <TradeStatusBadge estado={trade.estado} />
        {trade.score !== undefined && trade.score !== null && (
          <span className="font-mono text-slate-300">Score: {trade.score}</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div>
          <ChecklistPanel checklist={trade.checklist} />
          {inProgress && <div className="mt-4"><ManualEditPanel nextField={nextField} onSave={handleManualSave} /></div>}
        </div>
        <div>
          {needsClose ? (
            <CloseTradeForm onClose={handleClose} />
          ) : !inProgress ? (
            <p className="font-mono text-slate-300">
              Resultado: {trade.resultado} — Emoción: {trade.emocion}
            </p>
          ) : null}
          <div className="h-96 mt-4">
            <ChatPanel chatLog={trade.chatLog} onSend={handleSend} disabled={!inProgress} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default TradePage;
