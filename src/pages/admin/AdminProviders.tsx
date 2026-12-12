import { useEffect, useState } from 'react';
import { CloudUpload, Plus, Trash2, Power } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Input, Textarea, Badge, Table, EmptyRow, Modal } from '@/components/ui';
import { formatUsd, formatDate } from '@/lib/utils';
import type { Provider } from '@/types';

export default function AdminProviders() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ name: '', owner_name: '', provider_type: 'google_ai', credential_json: '' });

  const load = async () => {
    const { data } = await supabase.from('providers').select('*').order('created_at', { ascending: false });
    setProviders(data ?? []);
  };

  useEffect(() => { load(); }, []);

  const readFile = async (f: File) => {
    try {
      const text = await f.text();
      JSON.parse(text);
      setForm(prev => ({ ...prev, credential_json: text }));
    } catch {
      alert('That file does not contain valid JSON');
    }
  };

  const add = async () => {
    let cred = null;
    try { cred = JSON.parse(form.credential_json); } catch { alert('Credential JSON is not valid JSON'); return; }
    setLoading(true);
    const { error } = await supabase.from('providers').insert({
      name: form.name,
      owner_name: form.owner_name,
      provider_type: form.provider_type,
      credential_json: cred,
    });
    setLoading(false);
    if (error) { alert(error.message); return; }
    setShowAdd(false);
    setForm({ name: '', owner_name: '', provider_type: 'google_ai', credential_json: '' });
    load();
  };

  const toggle = async (p: Provider) => {
    await supabase.from('providers').update({ status: p.status === 'active' ? 'inactive' : 'active' }).eq('id', p.id);
    load();
  };

  const remove = async (p: Provider) => {
    if (!confirm('Delete this provider account?')) return;
    await supabase.from('providers').delete().eq('id', p.id);
    load();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="JSON Provider Accounts"
          subtitle="Google Cloud / AI credentials collected from JSON owners"
          action={<Button onClick={() => setShowAdd(true)}><Plus className="h-4 w-4" /> Add Provider</Button>}
        />
        <Table head={['Name', 'Owner', 'Type', 'Total Spent', 'Status', 'Added', 'Actions']}>
          {providers.length === 0 && <EmptyRow colSpan={7} text="No provider accounts yet" />}
          {providers.map(p => (
            <tr key={p.id} className="text-slate-700">
              <td className="px-6 py-3 font-medium text-slate-900">{p.name}</td>
              <td className="px-6 py-3">{p.owner_name}</td>
              <td className="px-6 py-3"><Badge tone="blue">{p.provider_type}</Badge></td>
              <td className="px-6 py-3">{formatUsd(p.total_spent_usd)}</td>
              <td className="px-6 py-3"><Badge tone={p.status === 'active' ? 'green' : 'slate'}>{p.status}</Badge></td>
              <td className="px-6 py-3">{formatDate(p.created_at)}</td>
              <td className="px-6 py-3">
                <div className="flex gap-2">
                  <button onClick={() => toggle(p)} title="Toggle active" className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                    <Power className="h-4 w-4" />
                  </button>
                  <button onClick={() => remove(p)} title="Delete" className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {showAdd && (
        <Modal title="Add JSON Provider Account" onClose={() => setShowAdd(false)}>
          <div className="space-y-4">
            <Input label="Account Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Rahim GCP 01" />
            <Input label="Owner Name (JSON Provider)" value={form.owner_name} onChange={e => setForm({ ...form, owner_name: e.target.value })} placeholder="e.g. Rahim" />
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Provider Type</span>
              <select
                value={form.provider_type}
                onChange={e => setForm({ ...form, provider_type: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              >
                <option value="google_ai">Google AI (Gemini API)</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Upload credential JSON file</span>
              <label
                onDragOver={e => e.preventDefault()}
                onDrop={async e => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) await readFile(f);
                }}
                className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-emerald-400 hover:bg-emerald-50/40"
              >
                <CloudUpload className="h-6 w-6 text-slate-400" />
                <span className="text-sm font-medium text-slate-600">Choose a .json file or drag it here</span>
                <span className="text-xs text-slate-400">The file content is loaded into the box below — nothing is uploaded until you save.</span>
                <input type="file" accept=".json,application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) readFile(f); }} />
              </label>
            </label>
            <Textarea
              label="Or paste the JSON here"
              rows={6}
              value={form.credential_json}
              onChange={e => setForm({ ...form, credential_json: e.target.value })}
              placeholder='{ "api_key": "AIza..." }'
            />
            <p className="text-xs text-slate-500">For Google AI, paste: {'{ "api_key": "..." }'}. Stored securely, never shown again.</p>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button onClick={add} loading={loading}><CloudUpload className="h-4 w-4" /> Save Provider</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
