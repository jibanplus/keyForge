import { useEffect, useState } from 'react';
import { Check, X, Copy } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Table, EmptyRow, Badge, Button } from '@/components/ui';
import { formatUsd, formatDate } from '@/lib/utils';
import type { Withdrawal } from '@/types';

export default function AdminWithdrawals() {
  const [rows, setRows] = useState<Withdrawal[]>([]);

  const load = async () => {
    const { data } = await supabase
      .from('withdrawals')
      .select('*, profiles(email)')
      .order('created_at', { ascending: false })
      .limit(200);
    setRows(data ?? []);
  };

  useEffect(() => { load(); }, []);

  const act = async (w: Withdrawal, action: 'approve' | 'reject') => {
    if (action === 'approve' && !confirm('Approve ' + formatUsd(w.amount_usd) + ' to ' + w.wallet_address + '? Confirm only after sending the payment.')) return;
    const { error } = await supabase.rpc(action === 'approve' ? 'admin_approve_withdrawal' : 'admin_reject_withdrawal', { p_wd: w.id });
    if (error) alert('Could not process this withdrawal. Please try again.');
    load();
  };

  const copy = (addr: string) => navigator.clipboard.writeText(addr);

  const pending = rows.filter(w => w.status === 'pending');

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Pending Withdrawals" subtitle="Send the BEP20 payment, then approve. Rejected requests return the amount to the seller's wallet." />
        <Table head={['Seller', 'Amount', 'BEP20 Address', 'Date', 'Actions']}>
          {pending.length === 0 && <EmptyRow colSpan={5} text="No pending withdrawals" />}
          {pending.map(w => (
            <tr key={w.id} className="text-slate-700">
              <td className="px-6 py-3 font-mono text-xs text-slate-500">{w.profiles?.email ?? w.seller_id.slice(0, 8)}</td>
              <td className="px-6 py-3 font-semibold text-slate-900">{formatUsd(w.amount_usd)}</td>
              <td className="px-6 py-3">
                <button onClick={() => copy(w.wallet_address)} className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-600 transition hover:text-emerald-600" title="Copy address">
                  {w.wallet_address.slice(0, 12)}...{w.wallet_address.slice(-8)}
                  <Copy className="h-3 w-3" />
                </button>
              </td>
              <td className="px-6 py-3">{formatDate(w.created_at)}</td>
              <td className="px-6 py-3">
                <div className="flex gap-2">
                  <Button className="!px-3 !py-1.5" onClick={() => act(w, 'approve')}><Check className="h-4 w-4" /> Approve</Button>
                  <Button variant="danger" className="!px-3 !py-1.5" onClick={() => act(w, 'reject')}><X className="h-4 w-4" /></Button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card>
        <CardHeader title="History" />
        <Table head={['Seller', 'Amount', 'Address', 'Status', 'Date']}>
          {rows.filter(w => w.status !== 'pending').length === 0 && <EmptyRow colSpan={5} text="Nothing yet" />}
          {rows.filter(w => w.status !== 'pending').map(w => (
            <tr key={w.id} className="text-slate-700">
              <td className="px-6 py-3 font-mono text-xs text-slate-500">{w.profiles?.email ?? w.seller_id.slice(0, 8)}</td>
              <td className="px-6 py-3 font-semibold text-slate-900">{formatUsd(w.amount_usd)}</td>
              <td className="px-6 py-3 font-mono text-xs">{w.wallet_address.slice(0, 12)}...</td>
              <td className="px-6 py-3"><Badge tone={w.status === 'approved' ? 'green' : 'red'}>{w.status}</Badge></td>
              <td className="px-6 py-3">{formatDate(w.processed_at ?? w.created_at)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
