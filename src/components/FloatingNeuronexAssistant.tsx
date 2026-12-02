import React, { useState } from 'react';
import { Bot, Send, X, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';

const FLOATING_PROMPTS = [
  'Show all critical garbage locations in India.',
  'Show garbage hotspots in Bihar.',
  'Which districts have pending waste collection?',
  'Show all industrial waste locations.',
  'Which areas need immediate cleaning?',
  'Show garbage collection vehicles near Patna.',
];

export function FloatingNeuronexAssistant() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([
    {
      role: 'assistant',
      text: 'I am NEURONEX AI. Ask me about live critical hotspots, pending collections, industrial waste sites, or vehicles near any Indian city.',
    },
  ]);

  const sendMessage = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;

    const nextHistory = [...messages, { role: 'user' as const, text: query }];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setLoading(true);

    try {
      const res = await apiFetch<{ reply: string }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: query,
          history: nextHistory.slice(-6),
        }),
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.reply }]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: err.message || 'Unable to reach NEURONEX AI right now.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open ? (
        <div className="w-[340px] sm:w-[380px] rounded-2xl border border-emerald-500/40 bg-white dark:bg-[#0B1220] shadow-2xl overflow-hidden flex flex-col max-h-[520px]">
          <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-1">
                  <span>NEURONEX AI</span>
                  <Sparkles className="w-3 h-3 text-cyan-400" />
                </div>
                <div className="text-[10px] font-mono text-emerald-400">Pan-India Live Data Assistant</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close NEURONEX AI"
              className="p-1 rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 overflow-y-auto space-y-2.5 flex-1 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {FLOATING_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:border-emerald-500 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            {messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-xl px-3 py-2 leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-emerald-600 text-white ml-8'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 mr-6 border border-slate-200 dark:border-slate-800'
                }`}
              >
                {m.text}
              </div>
            ))}

            {loading && (
              <div className="text-[11px] font-mono text-emerald-500 px-1">
                Querying Pan-India database...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-slate-50 dark:bg-slate-900/70"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask NEURONEX AI..."
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={loading}
              aria-label="Send query"
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 p-2 text-white"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-3 text-xs font-semibold shadow-2xl border border-emerald-400/40 transition-transform hover:scale-[1.02]"
        >
          <Bot className="w-4 h-4" />
          <span>NEURONEX AI</span>
        </button>
      )}
    </div>
  );
}
