import { useEffect, useRef, useState } from 'react';
import { LifeBuoy, Send, MessageSquare, ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Input, Textarea, Badge, Table, EmptyRow } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import type { SupportTicket, SupportMessage } from '@/types';

const CATEGORIES = ['Payment / Top-up', 'Account issue', 'Withdrawal problem', 'API / Gateway', 'Other'];

export default function SellerSupport() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [active, setActive] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState({ category: CATEGORIES[0], subject: '', message: '' });
  const { session } = useAuth();
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    const { data } = await supabase
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false });
    setTickets(data ?? []);
  };

  const loadMessages = async (t: SupportTicket) => {
    const { data } = await supabase
      .from('support_messages')
      .select('*')
      .eq('ticket_id', t.id)
      .order('created_at', { ascending: true });
    setMessages(data ?? []);
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const openTicket = (t: SupportTicket) => { setActive(t); loadMessages(t); };

  const submit = async () => {
    if (!form.subject.trim() || !form.message.trim()) { alert('Please fill in the subject and message'); return; }
    setLoading(true);
    const { data, error } = await supabase.from('support_tickets').insert({
      user_id: session!.user.id,
      email: session!.user.email ?? null,
      category: form.category,
      subject: form.subject.trim(),
      message: form.message.trim(),
    }).select().single();
    setLoading(false);
    if (error || !data) { alert('Could not send your request. Please try again.'); return; }
    // first message goes into the thread
    await supabase.from('support_messages').insert({ ticket_id: data.id, sender_id: session!.user.id, is_admin: false, message: form.message.trim() });
    setShowForm(false);
    setForm({ category: CATEGORIES[0], subject: '', message: '' });
    load();
    openTicket(data as SupportTicket);
  };

  const sendReply = async () => {
    if (!reply.trim() || !active || !session) return;
    setSending(true);
    await supabase.from('support_messages').insert({ ticket_id: active.id, sender_id: session.user.id, is_admin: false, message: reply.trim() });
    setSending(false);
    setReply('');
    loadMessages(active);
  };

  const tone = (s: SupportTicket['status']) => (s === 'answered' ? 'green' : s === 'closed' ? 'slate' : 'amber');

  if (active) {
    return (
      <Card>
        <CardHeader
          title={active.subject}
          subtitle={active.category + ' · ' + new Date(active.created_at).toLocaleString()}
          action={
            <div className="flex items-center gap-2">
              <Badge tone={tone(active.status)}>{active.status}</Badge>
              <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => { setActive(null); setMessages([]); }}><ArrowLeft className="h-4 w-4" /> Back</Button>
            </div>
          }
        />
        <div className="max-h-[55vh] space-y-3 overflow-y-auto px-6 py-4">
          {messages.map(m => (
            <div key={m.id} className={'flex ' + (m.is_admin ? 'justify-start' : 'justify-end')}>
              <div className={'max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ' + (m.is_admin ? 'bg-slate-800 text-slate-200' : 'bg-emerald-600 text-white')}>
                {m.is_admin && <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-400">Admin</p>}
                <p className="whitespace-pre-wrap">{m.message}</p>
                <p className={'mt-1 text-[10px] ' + (m.is_admin ? 'text-slate-400' : 'text-emerald-100')}>{new Date(m.created_at).toLocaleTimeString()}</p>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
        {active.status !== 'closed' && (
          <div className="flex gap-2 border-t border-slate-800 px-6 py-4">
            <input
              value={reply}
              onChange={e => setReply(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply(); } }}
              placeholder="Type your reply..."
              className="flex-1 rounded-lg border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30"
            />
            <Button onClick={sendReply} loading={sending}><Send className="h-4 w-4" /></Button>
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
            <LifeBuoy className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-slate-100">Need help?</h3>
            <p className="mt-1 text-sm text-slate-400">
              Payment, top-up, withdrawal or account problems — start a conversation and the admin will reply right here.
            </p>
          </div>
          <Button onClick={() => setShowForm(true)}><Send className="h-4 w-4" /> New Request</Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="My Requests" subtitle="Click a ticket to open the conversation" />
        <Table head={['Subject', 'Category', 'Status', 'Last Update', '']}>
          {tickets.length === 0 && <EmptyRow colSpan={5} text="No requests yet" />}
          {tickets.map(t => (
            <tr key={t.id} className="cursor-pointer text-slate-300 transition hover:bg-slate-800" onClick={() => openTicket(t)}>
              <td className="px-6 py-3">
                <div className="flex items-center gap-2 font-medium text-slate-100">
                  <MessageSquare className="h-4 w-4 text-slate-400" /> {t.subject}
                </div>
                <div className="mt-1 line-clamp-1 text-xs text-slate-400">{t.message}</div>
              </td>
              <td className="px-6 py-3 text-sm">{t.category}</td>
              <td className="px-6 py-3"><Badge tone={tone(t.status)}>{t.status}</Badge></td>
              <td className="px-6 py-3 text-sm text-slate-400">{new Date(t.updated_at).toLocaleString()}</td>
              <td className="px-6 py-3 text-right text-xs text-emerald-400">Open →</td>
            </tr>
          ))}
        </Table>
      </Card>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-lg rounded-xl bg-slate-900 p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-semibold text-slate-100">New Support Request</h3>
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-300">Category</span>
                <select
                  value={form.category}
                  onChange={e => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                >
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <Input label="Subject" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} placeholder="e.g. Top-up not credited" />
              <Textarea label="Describe your problem" rows={5} value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} placeholder="Tell us what happened — include payment transaction ID if it's about a top-up." />
              <div className="flex justify-end gap-3 pt-2">
                <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
                <Button onClick={submit} loading={loading}><Send className="h-4 w-4" /> Send Request</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
