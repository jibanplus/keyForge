import { useEffect, useRef, useState } from 'react';
import { Send, Inbox, ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Badge, Table, EmptyRow } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import type { SupportTicket, SupportMessage } from '@/types';

export default function AdminSupport() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [active, setActive] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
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

  const sendReply = async () => {
    if (!reply.trim() || !active || !session) return;
    setSending(true);
    await supabase.from('support_messages').insert({ ticket_id: active.id, sender_id: session.user.id, is_admin: true, message: reply.trim() });
    setSending(false);
    setReply('');
    loadMessages(active);
    load();
  };

  const setStatus = async (status: SupportTicket['status']) => {
    if (!active) return;
    await supabase.from('support_tickets').update({ status, updated_at: new Date().toISOString() }).eq('id', active.id);
    setActive({ ...active, status });
    load();
  };

  const tone = (s: SupportTicket['status']) => (s === 'answered' ? 'green' : s === 'closed' ? 'slate' : 'amber');

  if (active) {
    return (
      <Card>
        <CardHeader
          title={active.subject}
          subtitle={(active.email ?? '') + ' · ' + active.category}
          action={
            <div className="flex items-center gap-2">
              <Badge tone={tone(active.status)}>{active.status}</Badge>
              {active.status !== 'closed'
                ? <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setStatus('closed')}>Close</Button>
                : <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setStatus('open')}>Reopen</Button>}
              <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => { setActive(null); setMessages([]); }}><ArrowLeft className="h-4 w-4" /> Back</Button>
            </div>
          }
        />
        <div className="max-h-[55vh] space-y-3 overflow-y-auto px-6 py-4">
          {messages.map(m => (
            <div key={m.id} className={'flex ' + (m.is_admin ? 'justify-end' : 'justify-start')}>
              <div className={'max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ' + (m.is_admin ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-200')}>
                {!m.is_admin && <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Seller</p>}
                <p className="whitespace-pre-wrap">{m.message}</p>
                <p className={'mt-1 text-[10px] ' + (m.is_admin ? 'text-emerald-100' : 'text-slate-400')}>{new Date(m.created_at).toLocaleTimeString()}</p>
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
    <Card>
      <CardHeader title="Support Requests" subtitle="Click a ticket to open the conversation" />
      <Table head={['From', 'Subject', 'Category', 'Status', 'Updated', '']}>
        {tickets.length === 0 && <EmptyRow colSpan={6} text="No support requests yet" />}
        {tickets.map(t => (
          <tr key={t.id} className="cursor-pointer text-slate-300 transition hover:bg-slate-800" onClick={() => openTicket(t)}>
            <td className="px-6 py-3 font-mono text-xs text-slate-400">{t.email ?? t.user_id.slice(0, 8)}</td>
            <td className="px-6 py-3 font-medium text-slate-100">{t.subject}</td>
            <td className="px-6 py-3 text-sm">{t.category}</td>
            <td className="px-6 py-3"><Badge tone={tone(t.status)}>{t.status}</Badge></td>
            <td className="px-6 py-3 text-sm text-slate-400">{new Date(t.updated_at).toLocaleString()}</td>
            <td className="px-6 py-3 text-right"><Inbox className="ml-auto h-4 w-4 text-emerald-400" /></td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}
