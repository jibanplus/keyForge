import { useEffect, useState } from 'react';
import { LifeBuoy, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Badge, Table, EmptyRow, Textarea } from '@/components/ui';
import type { SupportTicket } from '@/types';

export default function AdminSupport() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false });
    setTickets(data ?? []);
  };

  useEffect(() => { load(); }, []);

  const reply = async (t: SupportTicket) => {
    if (!replyText.trim()) { alert('Write a reply first'); return; }
    setSaving(true);
    const { error } = await supabase
      .from('support_tickets')
      .update({ admin_reply: replyText.trim(), status: 'answered', updated_at: new Date().toISOString() })
      .eq('id', t.id);
    setSaving(false);
    if (error) { alert('Could not save the reply. Please try again.'); return; }
    setReplyFor(null);
    setReplyText('');
    load();
  };

  const setStatus = async (t: SupportTicket, status: SupportTicket['status']) => {
    await supabase.from('support_tickets').update({ status, updated_at: new Date().toISOString() }).eq('id', t.id);
    load();
  };

  const tone = (s: SupportTicket['status']) => (s === 'answered' ? 'green' : s === 'closed' ? 'slate' : 'amber');

  return (
    <Card>
      <CardHeader title="Support Requests" subtitle="Reply to seller help requests — payment, account and withdrawal issues" />
      <Table head={['From', 'Subject', 'Category', 'Message', 'Status', 'Reply', 'Actions']}>
        {tickets.length === 0 && <EmptyRow colSpan={7} text="No support requests yet" />}
        {tickets.map(t => (
          <tr key={t.id} className="text-slate-700 align-top">
            <td className="px-6 py-3 font-mono text-xs text-slate-500">{t.email ?? t.user_id.slice(0, 8)}</td>
            <td className="px-6 py-3 font-medium text-slate-900">{t.subject}</td>
            <td className="px-6 py-3 text-sm">{t.category}</td>
            <td className="max-w-xs px-6 py-3 text-sm text-slate-600">
              <span className="whitespace-pre-wrap">{t.message}</span>
              <div className="mt-1 text-xs text-slate-400">{new Date(t.created_at).toLocaleString()}</div>
            </td>
            <td className="px-6 py-3"><Badge tone={tone(t.status)}>{t.status}</Badge></td>
            <td className="max-w-xs px-6 py-3 text-sm">
              {replyFor === t.id ? (
                <div className="space-y-2">
                  <Textarea label="Reply" rows={3} value={replyText} onChange={e => setReplyText(e.target.value)} placeholder="Write your reply..." />
                  <div className="flex gap-2">
                    <Button className="!px-3 !py-1.5" loading={saving} onClick={() => reply(t)}><Send className="h-4 w-4" /> Send</Button>
                    <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => { setReplyFor(null); setReplyText(''); }}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <span className="whitespace-pre-wrap text-slate-600">{t.admin_reply ?? <span className="text-slate-400">—</span>}</span>
              )}
            </td>
            <td className="px-6 py-3">
              <div className="flex gap-2">
                {replyFor !== t.id && t.status !== 'closed' && (
                  <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => { setReplyFor(t.id); setReplyText(t.admin_reply ?? ''); }}>
                    <LifeBuoy className="h-4 w-4" /> {t.admin_reply ? 'Edit reply' : 'Reply'}
                  </Button>
                )}
                {t.status !== 'closed' ? (
                  <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setStatus(t, 'closed')}>Close</Button>
                ) : (
                  <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setStatus(t, 'open')}>Reopen</Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}
