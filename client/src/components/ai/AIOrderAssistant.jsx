import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Send, X } from 'lucide-react';
import { queryAiAssistant } from '../../services/aiApi';

const ROLE_PROMPTS = {
  customer: ['Best Veg Kitchens', 'Meals Under ₹150', 'Track My Order', 'My Subscriptions'],
  provider: ["Today's Orders", 'My Revenue', 'Best-Selling Dishes', 'Pending Orders'],
  delivery: ['New Delivery Requests', 'My Active Deliveries', "Today's Earnings", 'Delivery History'],
  admin: ['Platform Overview', 'Total Revenue', 'Active Providers', 'Platform Performance'],
  guest: ['Best Veg Kitchens', 'Meals Under ₹150', 'Gujarati Kitchens']
};

const resolveUiRole = (user) => {
  const raw = String(user?.role || '').toLowerCase();
  if (raw === 'driver' || raw === 'delivery_partner' || raw === 'delivery') return 'delivery';
  if (raw === 'super_admin' || raw === 'superadmin' || raw === 'admin') return 'admin';
  if (raw === 'provider') return 'provider';
  if (raw === 'customer') return 'customer';
  return 'guest';
};

const buildWelcomeMessage = (user, uiRole) => {
  if (!user) {
    return 'Hi! I am TiffinLink AI. Ask me to recommend local kitchens, veg meals, or help with your order.';
  }
  const name = user.name ? ` ${user.name}` : '';
  if (uiRole === 'provider') return `Hi${name}! Ask me about your kitchen's orders, revenue, stock, or top-selling dishes.`;
  if (uiRole === 'delivery') return `Hi${name}! Ask me about new delivery requests, active pickups, or your earnings.`;
  if (uiRole === 'admin') return `Hi${name}! Ask me for platform-wide analytics, revenue, active providers, or security alerts.`;
  return `Hi${name}! Ask me about your orders, kitchen matches, subscriptions, or meal suggestions.`;
};

const renderInlineBold = (text) => {
  const parts = String(text || '').split(/\*\*([^*]+)\*\*/g);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <strong key={idx} className="font-semibold">
        {part}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
};

const renderFormattedMessage = (rawText) => {
  const lines = String(rawText || '').split('\n');
  return (
    <div className="space-y-1">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
          const heading = trimmed.replace(/^#{2,3}\s+/, '');
          return (
            <div key={i} className="font-semibold text-[13px] pt-0.5">
              {renderInlineBold(heading)}
            </div>
          );
        }

        if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          const content = trimmed.replace(/^[-•]\s+/, '');
          return (
            <div key={i} className="flex items-start gap-1.5 pl-1">
              <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
              <span>{renderInlineBold(content)}</span>
            </div>
          );
        }

        return <div key={i}>{renderInlineBold(trimmed)}</div>;
      })}
    </div>
  );
};

export default function AIOrderAssistant({ currentUser = null }) {
  const uiRole = resolveUiRole(currentUser);
  const quickPrompts = ROLE_PROMPTS[uiRole] || ROLE_PROMPTS.guest;
  const userSessionKey = `${currentUser?._id || currentUser?.id || 'guest'}:${uiRole}`;

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [coords, setCoords] = useState(null);
  const [messages, setMessages] = useState([
    { role: 'assistant', text: buildWelcomeMessage(currentUser, uiRole) }
  ]);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    setMessages([{ role: 'assistant', text: buildWelcomeMessage(currentUser, uiRole) }]);
    setInput('');
  }, [userSessionKey]);

  useEffect(() => {
    if (!open) return;
    if (currentUser?.currentLocation?.latitude && currentUser?.currentLocation?.longitude) {
      setCoords({
        lat: Number(currentUser.currentLocation.latitude),
        lng: Number(currentUser.currentLocation.longitude)
      });
      return;
    }
    const defAddr = Array.isArray(currentUser?.savedAddresses)
      ? currentUser.savedAddresses.find((a) => a.isDefault) || currentUser.savedAddresses[0]
      : null;
    if (defAddr?.lat && defAddr?.lng) {
      setCoords({ lat: Number(defAddr.lat), lng: Number(defAddr.lng) });
    }
    if (navigator.geolocation && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (res.state === 'granted') {
            navigator.geolocation.getCurrentPosition(
              (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
              () => {}
            );
          }
        })
        .catch(() => {});
    }
  }, [open, currentUser]);

  useEffect(() => {
    if (open && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, loading]);

  const sendQuery = async (rawQuery) => {
    const q = String(rawQuery || '').trim();
    if (!q || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setInput('');
    setLoading(true);
    try {
      const res = await queryAiAssistant(q, coords);
      const ans = res.data?.answer || 'I could not retrieve a response right now.';
      setMessages((prev) => [...prev, { role: 'assistant', text: ans }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: err.message || 'Unable to reach AI Assistant right now.' }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = (e) => {
    e.preventDefault();
    sendQuery(input);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-[9990] inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-onyx-black text-bone-white dark:bg-bone-white dark:text-onyx-black shadow-2xl border border-outline-variant/40 text-xs font-semibold hover:scale-[1.03] transition cursor-pointer"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <Sparkles className="w-4 h-4 text-amber-400 dark:text-amber-700" />
        <span>Ask TiffinLink AI</span>
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-[9990] w-80 sm:w-96 rounded-2xl bg-bone-white dark:bg-zinc-950 border border-outline-variant dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden">
      <div className="px-4 py-3 bg-surface-container dark:bg-zinc-900 border-b border-outline-variant dark:border-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <span className="text-xs font-semibold text-onyx-black dark:text-bone-white">
            TiffinLink AI Assistant
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 font-medium">
            LIVE
          </span>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close AI Assistant" className="cursor-pointer">
          <X className="w-4 h-4 text-secondary dark:text-zinc-400" />
        </button>
      </div>

      <div className="p-3 space-y-2 max-h-72 overflow-y-auto text-xs">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`p-2.5 rounded-xl max-w-[88%] leading-relaxed ${
              m.role === 'user'
                ? 'ml-auto bg-onyx-black text-bone-white dark:bg-bone-white dark:text-onyx-black whitespace-pre-line'
                : 'bg-surface-container dark:bg-zinc-900 text-onyx-black dark:text-zinc-200'
            }`}
          >
            {m.role === 'assistant' ? renderFormattedMessage(m.text) : m.text}
          </div>
        ))}
        {loading && (
          <div className="p-2 rounded-xl bg-surface-container dark:bg-zinc-900 text-secondary dark:text-zinc-400 w-fit">
            Checking live records...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="px-3 pb-2 flex flex-wrap gap-1.5">
        {quickPrompts.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => sendQuery(qp)}
            disabled={loading}
            className="text-[11px] px-2.5 py-1 rounded-full bg-surface-container dark:bg-zinc-900 border border-outline-variant dark:border-zinc-800 text-secondary dark:text-zinc-300 hover:border-onyx-black transition cursor-pointer"
          >
            {qp}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSend}
        className="p-2 border-t border-outline-variant dark:border-zinc-800 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about kitchens, meals, or orders..."
          className="flex-1 px-3 py-1.5 rounded-lg bg-surface-container dark:bg-zinc-900 text-xs text-onyx-black dark:text-bone-white outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="p-2 rounded-lg bg-onyx-black text-bone-white dark:bg-bone-white dark:text-onyx-black cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
