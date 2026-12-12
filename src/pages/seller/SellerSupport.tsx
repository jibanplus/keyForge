import { useEffect, useState } from 'react';
import { LifeBuoy, Send, MessageSquare } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Input, Textarea, Badge, Table, EmptyRow } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import type { SupportTicket } from '@/types';

const CATEGORIES = ['Payment / Top-up', 'Account issue', 'Withdrawal problem', 'API / Gateway', 'Other'];

export default function SellerSupport() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ category: CATEGORIES[0], subject: '', message: '' });
  const { session } = useAuth();

  const load = async () => {
    const { data } = await supabase
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false });
    setTickets(data ?? []);
  };

  useEffect(() => { load(); }, []);

  const submit = async () => {
    if (!form.subject.trim() || !form.message.trim()) { alert('Please fill in the subject and message'); return; }
    setLoading(true);
    const { error } = await supabase.from('support_tickets').insert({
      user_id: session!.user.id,
      email: session!.user.email ?? null,
      category: form.category,
      subject: form.subject.trim(),
      message: form.message.trim(),
    });
    setLoading(false);
    if (error) { alert('Could not send your request. Please try again.'); return; }
    setShowForm(false);
    setForm({ category: CATEGORIES[0], subject: '', message: '' });
    load();
  };

  const tone = (s: SupportTicket['status']) => (s === 'answered' ? 'green' : s === 'closed' ? 'slate' : 'amber');

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <LifeBuoy className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-slate-900">Need help?</h3>
            <p className="mt-1 text-sm text-slate-500">
              Payment, top-up, withdrawal or account problems — send us a request and the admin will reply here.
            </p>
          </div>
          <Button onClick={() => setShowForm(true)}><Send className="h-4 w-4" /> New Request</Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="My Requests" subtitle="Track your support tickets and admin replies" />
        <Table head={['Subject', 'Category', 'Status', 'Reply', 'Date']}>
          {tickets.length === 0 && <EmptyRow colSpan={5} text="No requests yet" />}
          {tickets.map(t => (
            <tr key={t.id} className="text-slate-700 align-top">
              <td className="px-6 py-3">
                <div className="font-medium text-slate-900">{t.subject}</div>
                <div className="mt-1 flex items-start gap-1.5 text-xs text-slate-500">
                  <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-pre-wrap">{t.message}</span>
                </div>
              </td>
              <td className="px-6 py-3 text-sm">{t.category}</td>
              <td className="px-6 py-3"><Badge tone={tone(t.status)}>{t.status}</Badge></td>
              <td className="max-w-xs px-6 py-3 text-sm">
                {t.admin_reply
                  ? <span className="whitespace-pre-wrap text-slate-600">{t.admin_reply}</span>
                  : <span className="text-slate-400">—</span>}
              </td>
              <td className="px-6 py-3 text-sm text-slate-500">{new Date(t.created_at).toLocaleDateString()}</td>
            </tr>
          ))}
        </Table>
      </Card>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-semibold text-slate-900">New Support Request</h3>
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Category</span>
                <select
                  value={form.category}
                  onChange={e => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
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
