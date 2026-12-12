import { useEffect, useState } from 'react';
import { Wallet, Clock, Banknote } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Input, Badge, Table, EmptyRow } from '@/components/ui';
import { formatUsd, formatDate } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import type { Withdrawal } from '@/types';

export default function SellerWithdraw() {
  const [rows, setRows] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ amount: '', wallet: '' });
  const { profile, refreshProfile } = useAuth();

  const load = async () => {
    if (!profile) return;
    const { data } = await supabase
      .from('withdrawals')
      .select('*')
      .eq('seller_id', profile.id)
      .order('created_at', { ascending: false });
    setRows(data ?? []);
  };

  useEffect(() => { load(); }, [profile]);

  const submit = async () => {
    const amount = Number(form.amount);
    if (!amount || amount <= 0) { alert('Enter a valid amount'); return; }
    if (!form.wallet.trim()) { alert('Enter your BEP20 wallet address'); return; }
    if (!confirm('Withdraw ' + formatUsd(amount) + ' to ' + form.wallet.trim() + '? The amount leaves your wallet now and returns if the admin rejects it.')) return;
    setLoading(true);
    const { error } = await supabase.rpc('seller_request_withdrawal', {
      p_amount: amount,
      p_wallet: form.wallet.trim(),
    });
    setLoading(false);
    if (error) {
      alert(error.message === 'Insufficient balance' ? 'Insufficient balance.' : 'Could not submit the request. Please try again.');
      return;
    }
    setForm({ amount: '', wallet: '' });
    await refreshProfile();
    load();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm text-slate-400">Wallet Balance</p>
            <p className="text-2xl font-bold text-slate-100">{formatUsd(profile?.balance_usd)}</p>
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-sky-500/30 bg-sky-500/10 p-4 text-sm text-sky-200">
          <p className="font-medium">BEP20 withdrawal</p>
          <p className="mt-1">Enter your BEP20 (BSC) wallet address. The admin sends the payment and marks your request approved. If rejected, the amount returns to your wallet.</p>
        </div>

        <div className="mt-5 space-y-4">
          <Input label="Amount (USD)" type="number" step="0.01" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} />
          <Input label="BEP20 Wallet Address" value={form.wallet} onChange={e => setForm({ ...form, wallet: e.target.value })} placeholder="0x..." />
          <Button className="w-full" onClick={submit} loading={loading}><Banknote className="h-4 w-4" /> Request Withdrawal</Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="Withdrawal History" />
        <Table head={['Amount', 'Wallet', 'Status', 'Date']}>
          {rows.length === 0 && <EmptyRow colSpan={4} text="No withdrawal requests yet" />}
          {rows.map(w => (
            <tr key={w.id} className="text-slate-300">
              <td className="px-6 py-3 font-semibold text-slate-100">{formatUsd(w.amount_usd)}</td>
              <td className="px-6 py-3 font-mono text-xs">{w.wallet_address.slice(0, 10)}...{w.wallet_address.slice(-6)}</td>
              <td className="px-6 py-3">
                <Badge tone={w.status === 'approved' ? 'green' : w.status === 'pending' ? 'amber' : 'red'}>
                  {w.status === 'pending' && <Clock className="mr-1 inline h-3 w-3" />}
                  {w.status}
                </Badge>
              </td>
              <td className="px-6 py-3">{formatDate(w.created_at)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
