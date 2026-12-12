import { useEffect, useState } from 'react';
import { Check, Power, Clock, Download } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Table, EmptyRow, Badge, Button, StatCard } from '@/components/ui';
import { formatDuration } from '@/lib/time';
import type { SellerFile } from '@/types';

export default function AdminSellerFiles() {
  const [files, setFiles] = useState<SellerFile[]>([]);
  const [tick, setTick] = useState(0);

  const load = async () => {
    const { data } = await supabase
      .from('seller_files')
      .select('*, profiles(email)')
      .order('created_at', { ascending: false });
    setFiles(data ?? []);
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    const t = setInterval(() => setTick(v => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const act = async (f: SellerFile, status: 'active' | 'suspended') => {
    const fn = f.status === 'pending' && status === 'active' ? 'admin_approve_file' : 'admin_set_file_status';
    const args = fn === 'admin_approve_file' ? { p_file: f.id } : { p_file: f.id, p_status: status };
    const { error } = await supabase.rpc(fn, args);
    if (error) alert('Could not update this file. Please try again.');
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

  const liveSeconds = (f: SellerFile) => {
    if (f.status !== 'active' || !f.activated_at) return Number(f.active_seconds ?? 0);
    return Number(f.active_seconds ?? 0) + Math.floor((Date.now() - new Date(f.activated_at).getTime()) / 1000);
  };

  const pending = files.filter(f => f.status === 'pending');
  const running = files.filter(f => f.status === 'active');

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Files" value={String(files.length)} icon={<Check className="h-5 w-5" />} />
        <StatCard label="Pending Review" value={String(pending.length)} icon={<Clock className="h-5 w-5" />} tone="warning" />
        <StatCard label="Running Now" value={String(running.length)} icon={<Power className="h-5 w-5" />} tone="success" />
      </div>

      <Card>
        <CardHeader title="Seller JSON Files" subtitle="Activate to start the time counter, suspend to pause it. Active files power the gateway." />
        <Table head={['Seller', 'File', 'Status', 'Active Time', 'Uploaded', 'Actions']}>
          {files.length === 0 && <EmptyRow colSpan={6} text="No seller files yet" />}
          {files.map(f => (
            <tr key={f.id} className="text-slate-700">
              <td className="px-6 py-3 font-mono text-xs text-slate-500">{f.profiles?.email ?? f.seller_id.slice(0, 8)}</td>
              <td className="px-6 py-3 font-medium text-slate-900">{f.name}</td>
              <td className="px-6 py-3"><Badge tone={f.status === 'active' ? 'green' : f.status === 'pending' ? 'amber' : 'red'}>{f.status}</Badge></td>
              <td className="px-6 py-3 font-mono text-xs">{formatDuration(liveSeconds(f))}</td>
              <td className="px-6 py-3 text-sm text-slate-500">{new Date(f.created_at).toLocaleDateString()}</td>
              <td className="px-6 py-3">
                <div className="flex gap-2">
                  <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => download(f)} title="Download JSON"><Download className="h-4 w-4" /></Button>
                  {f.status === 'pending' && (
                    <Button className="!px-3 !py-1.5" onClick={() => act(f, 'active')}><Check className="h-4 w-4" /> Approve</Button>
                  )}
                  {f.status === 'suspended' && (
                    <Button className="!px-3 !py-1.5" onClick={() => act(f, 'active')}><Power className="h-4 w-4" /> Resume</Button>
                  )}
                  {f.status === 'active' && (
                    <Button variant="danger" className="!px-3 !py-1.5" onClick={() => act(f, 'suspended')}><Power className="h-4 w-4" /> Suspend</Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
        <div className="px-6 pb-4 text-xs text-slate-400">Counters update live every second. {tick < 0 ? '' : ''}</div>
      </Card>
    </div>
  );
}
