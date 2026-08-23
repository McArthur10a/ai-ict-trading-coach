import { useState } from 'react';

function ChatPanel({ chatLog, onSend, disabled }) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!message.trim()) return;
    setError(null);
    setSending(true);
    try {
      await onSend(message);
      setMessage('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto flex flex-col gap-2 mb-4">
        {chatLog.map((entry, index) => (
          <div
            key={index}
            className={`max-w-[80%] px-3 py-2 rounded font-mono text-sm ${
              entry.role === 'user'
                ? 'self-end bg-accent-green/20 text-accent-green'
                : 'self-start bg-bg-panel text-slate-200'
            }`}
          >
            {entry.text}
          </div>
        ))}
      </div>
      {!disabled && (
        <>
          {error && <p className="text-accent-red text-sm mb-2">{error}</p>}
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Escribe tu respuesta..."
              className="flex-1 bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
            />
            <button
              type="submit"
              disabled={sending}
              className="bg-accent-green text-bg font-semibold rounded px-3 py-2 disabled:opacity-50"
            >
              Enviar
            </button>
          </form>
        </>
      )}
    </div>
  );
}

export default ChatPanel;
