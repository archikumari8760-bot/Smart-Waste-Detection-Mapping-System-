import React, { useRef, useState } from 'react';
import { Send, Bot, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
}

const SUGGESTED_QUESTIONS = [
  'Which Indian state has the highest waste hotspots?',
  'Show critical waste areas in Bihar.',
  'Which wards in Patna need immediate cleaning?',
  'What is the official helpline for Mumbai Municipal Corporation?',
  'Who is the sanitation inspector for Ward 12 Patna?',
  'Which city has the highest industrial waste?',
  'Show today’s garbage collections in Delhi.',
  'Which factories produce the highest industrial waste?',
  'Generate a summary waste report for Uttar Pradesh.',
];

export function AiAssistantView() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello. I am the Neuronex Pan-India AI Assistant. Ask me about waste hotspots across all 28 States and 8 Union Territories, municipal ward helplines, industrial waste clusters, or today’s collection operations.',
      meta: 'Grounded in Pan-India SQLite database · Zero fabricated contacts',
    },
  ]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'gemini' | 'demo'>('gemini');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const sendMessage = async (questionText?: string) => {
    const q = (questionText ?? input).trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: q };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!questionText) setInput('');
    setLoading(true);

    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);

    try {
      const res = await apiFetch<{ reply: string; modelUsed: string; isSimulated: boolean }>(
        '/api/assistant/chat',
        {
          method: 'POST',
          body: JSON.stringify({
            message: q,
            mode,
            history: nextHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          }),
        }
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          meta: res.isSimulated ? 'Predefined Demo Response' : `${res.modelUsed} · Live DB Context`,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: `Unable to complete AI request: ${err.message || 'Unknown error'}. You can switch to Demo Mode above to preview predefined answers.`,
          meta: 'API Error',
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Neuronex AI Assistant
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Environmental intelligence chatbot connected to live geospatial hotspot records.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
          <button
            type="button"
            onClick={() => setMode('gemini')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === 'gemini'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Gemini AI Live</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('demo')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === 'demo'
                ? 'bg-amber-600 text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Demo Responses
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Suggested Questions Sidebar */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Suggested Questions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select a prompt to query municipal hotspots and environmental risks.
          </p>
          <div className="space-y-2 pt-1">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendMessage(q)}
                className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-emerald-500/60 px-3 py-2.5 text-xs text-slate-700 dark:text-slate-200 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Chat Stream */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] flex flex-col h-[560px]">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {m.role === 'assistant' && (
                    <div className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-600 dark:text-emerald-400 mb-1">
                      <Bot className="w-3.5 h-3.5" />
                      <span>Neuronex AI · {m.meta}</span>
                    </div>
                  )}
                  <div className="whitespace-pre-line">{m.text}</div>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs font-mono text-slate-500 dark:text-slate-400">
                  Analyzing geospatial telemetry...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about any Indian state, city, ward helpline, factory cluster, or collection status..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
