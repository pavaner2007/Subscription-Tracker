import { Bot, Send, Sparkles, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiClient, parseApiError } from '../api/client';
import type { AiChatResponse } from '../types/api';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  referencedSubscriptions?: string[];
}

const QUICK_PROMPTS = [
  'Where can I save money?',
  'Summarize my upcoming bills',
  'Which budgets need attention?',
];

export function AiCopilotDrawer() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 1,
      role: 'assistant',
      text: 'Hi! I am SubTrack AI. Ask me about your upcoming renewals, category budgets, or where you can cut recurring spend.',
    },
  ]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: Date.now(),
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const response = await apiClient.post<AiChatResponse>('/ai/chat', { message: trimmed });
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          text: response.data.reply,
          referencedSubscriptions: response.data.referencedSubscriptions,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          text: parseApiError(err, 'Unable to reach SubTrack AI right now.').message,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <>
      {/* Floating Bottom-Right CTA */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed right-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-600 px-4 py-3 text-xs font-bold text-white shadow-xl shadow-indigo-500/30 transition hover:scale-105"
        >
          <Sparkles className="h-4 w-4" />
          Ask SubTrack AI
        </button>
      )}

      {/* Floating Copilot Chat Drawer */}
      {open && (
        <div
          role="dialog"
          aria-label="SubTrack AI Copilot"
          className="fixed right-4 bottom-4 z-50 flex h-[32rem] w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-slate-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                <Bot className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-sm font-bold">SubTrack AI Copilot</div>
                <div className="text-[11px] text-indigo-100">Live subscription & budget insights</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
              aria-label="Close AI Copilot"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-100'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.referencedSubscriptions && msg.referencedSubscriptions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {msg.referencedSubscriptions.map((subName) => (
                      <span
                        key={subName}
                        className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300"
                      >
                        {subName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-start">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400">
                  Thinking...
                </div>
              </div>
            )}
          </div>

          {/* Quick Prompt Chips */}
          <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-3 py-2 dark:border-slate-800">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(prompt)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:text-indigo-300"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-slate-800">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your subscriptions..."
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:opacity-50"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
