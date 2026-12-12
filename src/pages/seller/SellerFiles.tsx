import { useEffect, useState } from 'react';
import { CloudUpload, Clock, FileJson, Power, Download, RefreshCw, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Input, Textarea, Badge, Table, EmptyRow } from '@/components/ui';
import { formatDuration } from '@/lib/time';
import { formatUsd } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import type { SellerFile } from '@/types';

export default function SellerFiles() {
  const [files, setFiles] = useState<SellerFile[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [replaceFor, setReplaceFor] = useState<SellerFile | null>(null);
  const [replaceJson, setReplaceJson] = useState('');
  const [replaceLoading, setReplaceLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ name: '', credential_json: '' });
  const [tick, setTick] = useState(0);
  const { profile } = useAuth();

  const load = async () => {
    if (!profile) return;
    const { data } = await supabase
      .from('seller_files')
      .select('*')
      .eq('seller_id', profile.id)
      .order('created_at', { ascending: false });
    setFiles(data ?? []);
  };

  useEffect(() => { load(); }, [profile]);

  // live second-by-second tick for active files
  useEffect(() => {
    const t = setInterval(() => setTick(v => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const readFile = async (f: File) => {
    try {
      const text = await f.text();
      JSON.parse(text);
      setForm(prev => ({ ...prev, credential_json: text, name: prev.name || f.name.replace(/\.json$/i, '') }));
    } catch {
      alert('That file does not contain valid JSON');
    }
  };

  const upload = async () => {
    if (!form.name.trim()) { alert('Give this file a name'); return; }
    let cred: unknown;
    try { cred = JSON.parse(form.credential_json); } catch { alert('Credential JSON is not valid JSON'); return; }
    setLoading(true);
    const { error } = await supabase.rpc('seller_upload_file', {
      p_name: form.name.trim(),
      p_credential: cred,
      p_provider_type: 'google_ai',
    });
    setLoading(false);
    if (error) { alert(error.message === 'Account suspended' ? 'Your account is suspended — contact the admin.' : 'Could not upload the file. Please try again.'); return; }
    setShowAdd(false);
    setForm({ name: '', credential_json: '' });
    load();
  };

  const download = async (f: SellerFile) => {
    const { data, error } = await supabase
      .from('seller_files')
      .select('credential_json')
      .eq('id', f.id)
      .single();
    if (error || !data?.credential_json) { alert('Could not load the JSON content for this file.'); return; }
    const blob = new Blob([JSON.stringify(data.credential_json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (f.name || 'seller-file') + '.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const removeFile = async (f: SellerFile) => {
    if (!confirm('Delete "' + f.name + '"? This cannot be undone.')) return;
    await supabase.rpc('seller_delete_file', { p_file: f.id });
    load();
  };

  const replaceFile = async () => {
    if (!replaceFor) return;
    let cred: unknown;
    try { cred = JSON.parse(replaceJson); } catch { alert('Credential JSON is not valid JSON'); return; }
    setReplaceLoading(true);
    const { error } = await supabase.rpc('seller_replace_file', { p_file: replaceFor.id, p_credential: cred });
    setReplaceLoading(false);
    if (error) { alert('Could not replace the file.'); return; }
    setReplaceFor(null); setReplaceJson('');
    load();
  };

  const liveSeconds = (f: SellerFile) => {
    if (f.status !== 'active' || !f.activated_at) return Number(f.active_seconds ?? 0);
    return Number(f.active_seconds ?? 0) + Math.floor((Date.now() - new Date(f.activated_at).getTime()) / 1000);
  };

  const tone = (s: SellerFile['status']) =>
    s === 'active' ? 'green' : s === 'pending' ? 'amber' : 'red';

  return (
    <Card>
      <CardHeader
        title="My JSON Files"
        subtitle="Upload unlimited Google AI credential JSON files. Active time is counted while the admin keeps a file active."
        action={<Button onClick={() => setShowAdd(true)}><CloudUpload className="h-4 w-4" /> Upload JSON</Button>}
      />
      <Table head={['File', 'Status', 'Active Time', 'Usage', 'Uploaded', '']}>
        {files.length === 0 && <EmptyRow colSpan={6} text="No files yet — upload your first credential JSON" />}
        {files.map(f => (
          <tr key={f.id} className="text-slate-300">
            <td className="px-6 py-3">
              <div className="flex items-center gap-2">
                <FileJson className="h-4 w-4 text-slate-400" />
                <span className="font-medium text-slate-100">{f.name}</span>
              </div>
            </td>
            <td className="px-6 py-3"><Badge tone={tone(f.status)}>{f.status}</Badge></td>
            <td className="px-6 py-3">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                <Clock className={'h-3.5 w-3.5 ' + (f.status === 'active' ? 'text-emerald-500' : 'text-slate-400')} />
                {formatDuration(liveSeconds(f))}
              </span>
            </td>
            <td className="px-6 py-3">
              <span className="font-mono text-xs text-slate-400">{formatUsd(Number(f.usage_usd ?? 0))}</span>
            </td>
            <td className="px-6 py-3 text-sm text-slate-400">{new Date(f.created_at).toLocaleDateString()}</td>
            <td className="px-6 py-3 text-right">
              <div className="inline-flex gap-1.5">
                <Button variant="secondary" className="!px-3 !py-1.5" title="Download JSON" onClick={() => download(f)}><Download className="h-4 w-4" /></Button>
                <Button variant="secondary" className="!px-3 !py-1.5" title="Replace JSON" onClick={() => { setReplaceFor(f); setReplaceJson(''); }}><RefreshCw className="h-4 w-4" /></Button>
                <Button variant="danger" className="!px-3 !py-1.5" title="Delete file" onClick={() => removeFile(f)}><Trash2 className="h-4 w-4" /></Button>
              </div>
              {f.status === 'suspended' && <span className="ml-2 inline-flex items-center gap-1 text-xs text-rose-500"><Power className="h-3 w-3" /> paused by admin</span>}
            </td>
          </tr>
        ))}
      </Table>
      <div className="px-6 pb-4 text-xs text-slate-400">Live time updates every second for active files. {tick < 0 ? '' : ''}</div>

      {replaceFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70" onClick={() => setReplaceFor(null)} />
          <div className="relative w-full max-w-lg rounded-xl bg-slate-900 p-6 shadow-xl">
            <h3 className="mb-1 text-lg font-semibold text-slate-100">Replace JSON — {replaceFor.name}</h3>
            <p className="mb-4 text-sm text-slate-400">Upload a new credential JSON for this file. Status resets to pending for admin review.</p>
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-300">Choose a .json file</span>
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-700 bg-slate-800 px-4 py-6 text-center transition hover:border-emerald-400 hover:bg-emerald-500/10">
                  <CloudUpload className="h-6 w-6 text-slate-400" />
                  <span className="text-sm font-medium text-slate-400">{replaceJson ? 'JSON loaded — pick another to replace' : 'Choose a .json file or drag it here'}</span>
                  <input type="file" accept=".json,application/json" className="hidden" onChange={async e => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try { const t = await f.text(); JSON.parse(t); setReplaceJson(t); }
                    catch { alert('That file does not contain valid JSON'); }
                  }} />
                </label>
              </label>
              <Textarea label="Or paste the JSON here" rows={6} value={replaceJson} onChange={e => setReplaceJson(e.target.value)} placeholder='{ "api_key": "AIza..." }' />
              <div className="flex justify-end gap-3 pt-2">
                <Button variant="secondary" onClick={() => setReplaceFor(null)}>Cancel</Button>
                <Button onClick={replaceFile} loading={replaceLoading}><RefreshCw className="h-4 w-4" /> Replace</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70" onClick={() => setShowAdd(false)} />
          <div className="relative w-full max-w-lg rounded-xl bg-slate-900 p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-semibold text-slate-100">Upload JSON File</h3>
            <div className="space-y-4">
              <Input label="File Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. My GCP Key 01" />
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-300">Upload credential JSON file</span>
                <label
                  onDragOver={e => e.preventDefault()}
                  onDrop={async e => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) await readFile(f);
                  }}
                  className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-700 bg-slate-800 px-4 py-6 text-center transition hover:border-emerald-400 hover:bg-emerald-500/10"
                >
                  <CloudUpload className="h-6 w-6 text-slate-400" />
                  <span className="text-sm font-medium text-slate-400">Choose a .json file or drag it here</span>
                  <span className="text-xs text-slate-400">Unlimited uploads. The admin activates your file after review.</span>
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
              <div className="flex justify-end gap-3 pt-2">
                <Button variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
                <Button onClick={upload} loading={loading}><CloudUpload className="h-4 w-4" /> Upload</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
