import { useEffect, useState } from 'react';
import { Megaphone, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Input, Textarea, Table, EmptyRow, Badge } from '@/components/ui';
import { formatDate } from '@/lib/utils';
import type { Announcement } from '@/types';

export default function AdminUpdates() {
  const [rows, setRows] = useState<Announcement[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', body: '' });

  const load = async () => {
    const { data } = await supabase.from('announcements').select('*').order('created_at', { ascending: false });
    setRows(data ?? []);
  };

  useEffect(() => { load(); }, []);

  const post = async () => {
    if (!form.title.trim() || !form.body.trim()) { alert('Title and message required'); return; }
    const { error } = await supabase.from('announcements').insert({ title: form.title.trim(), body: form.body.trim() });
    if (error) { alert(error.message); return; }
    setShowForm(false); setForm({ title: '', body: '' }); load();
  };

  const remove = async (a: Announcement) => {
    if (!confirm('Delete this update?')) return;
    await supabase.from('announcements').delete().eq('id', a.id);
    load();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Latest Updates"
          subtitle="Announcements shown to all sellers on their dashboard"
          action={<Button onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> New Update</Button>}
        />
        <Table head={['Title', 'Message', 'Date', '']}>
          {rows.length === 0 && <EmptyRow colSpan={4} text="No updates yet" />}
          {rows.map(a => (
            <tr key={a.id} className="text-slate-300 align-top">
              <td className="px-6 py-3 font-medium text-slate-100">{a.title}</td>
              <td className="max-w-md px-6 py-3 text-sm text-slate-400"><span className="whitespace-pre-wrap">{a.body}</span></td>
              <td className="px-6 py-3 text-sm text-slate-400">{formatDate(a.created_at)}</td>
              <td className="px-6 py-3 text-right">
                <Button variant="danger" className="!px-3 !py-1.5" onClick={() => remove(a)}><Trash2 className="h-4 w-4" /></Button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-lg rounded-xl bg-slate-900 p-6 shadow-xl">
            <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-100"><Megaphone className="h-5 w-5 text-emerald-400" /> New Update</h3>
            <div className="space-y-4">
              <Input label="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. New payout schedule" />
              <Textarea label="Message" rows={5} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} placeholder="What changed? Sellers will see this on their dashboard." />
              <div className="flex justify-end gap-3">
                <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
                <Button onClick={post}>Publish</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
