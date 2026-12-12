import { useEffect, useState } from 'react';
import { Wallet, ArrowDownToLine, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Table, EmptyRow, StatCard, Badge, Modal, Button } from '@/components/ui';
import { formatUsd, formatDate } from '@/lib/utils';
import type { Profile, Withdrawal, BalanceTransaction } from '@/types';

type PayoutEvent = {
  id: string;
  kind: 'withdrawal' | 'balance';
  created_at: string;
  email: string;
  title: string;
  amount: number;
  status?: string;
  reason?: string;
  wallet?: string;
  balance_after?: number;
};

export default function AdminPayouts() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [txs, setTxs] = useState<BalanceTransaction[]>([]);
  const [selected, setSelected] = useState<PayoutEvent | null>(null);

  const load = async () => {
    const [p, w, t] = await Promise.all([
      supabase.from('profiles').select('*').eq('role', 'seller'),
      supabase.from('withdrawals').select('*, profiles(email)').order('created_at', { ascending: false }),
      supabase.from('balance_transactions').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    setProfiles(p.data ?? []);
    setWithdrawals((w.data ?? []) as Withdrawal[]);
    setTxs(t.data ?? []);
  };

  useEffect(() => { load(); }, []);

  const remaining = profiles.reduce((s, p) => s + Number(p.balance_usd ?? 0), 0);
  const paidOut = withdrawals.filter(w => w.status === 'approved').reduce((s, w) => s + Number(w.amount_usd ?? 0), 0);
  const pendingPayout = withdrawals.filter(w => w.status === 'pending').reduce((s, w) => s + Number(w.amount_usd ?? 0), 0);
  const totalLiability = remaining + paidOut;

  const emailById = new Map(profiles.map(p => [p.id, p.email]));
  const events: PayoutEvent[] = [
    ...withdrawals.map(w => ({
      id: 'w-' + w.id,
      kind: 'withdrawal' as const,
      created_at: w.created_at,
      email: w.profiles?.email ?? emailById.get(w.seller_id) ?? 'unknown',
      title: 'Withdrawal request',
      amount: Number(w.amount_usd),
      status: w.status,
      wallet: w.wallet_address,
    })),
    ...txs.map(t => ({
      id: 't-' + t.id,
      kind: 'balance' as const,
      created_at: t.created_at,
      email: emailById.get(t.user_id) ?? 'unknown',
      title: t.reason,
      amount: Number(t.delta),
      reason: t.reason,
      balance_after: Number(t.balance_after),
    })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Seller Amount" value={formatUsd(totalLiability)} icon={<Wallet className="h-5 w-5" />} />
        <StatCard label="Already Paid Out" value={formatUsd(paidOut)} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" />
        <StatCard label="Remaining to Pay" value={formatUsd(remaining)} icon={<Clock className="h-5 w-5" />} tone="warning" />
      </div>

      <Card>
        <CardHeader title="Payout History" subtitle={pendingPayout > 0 ? formatUsd(pendingPayout) + ' in pending withdrawal requests' : 'Latest payouts and balance transactions — click a row for details'} />
        <Table head={['Date', 'Seller', 'Type', 'Amount', 'Status', 'Details']}>
          {events.length === 0 && <EmptyRow colSpan={6} text="No transactions yet" />}
          {events.map(e => (
            <tr key={e.id} className="cursor-pointer text-slate-300 transition hover:bg-slate-800/60" onClick={() => setSelected(e)}>
              <td className="px-6 py-3">{formatDate(e.created_at)}</td>
              <td className="px-6 py-3 font-medium text-slate-100">{e.email}</td>
              <td className="px-6 py-3">
                <Badge tone={e.kind === 'withdrawal' ? 'blue' : 'slate'}>{e.kind === 'withdrawal' ? 'Withdrawal' : 'Balance'}</Badge>
              </td>
              <td className={'px-6 py-3 font-semibold ' + (e.amount >= 0 ? 'text-emerald-400' : 'text-rose-400')}>
                {e.amount >= 0 ? '+' : ''}{formatUsd(e.amount)}
              </td>
              <td className="px-6 py-3">
                {e.status ? (
                  <Badge tone={e.status === 'approved' ? 'green' : e.status === 'pending' ? 'amber' : 'red'}>
                    {e.status === 'approved' ? <CheckCircle2 className="mr-1 inline h-3 w-3" /> : e.status === 'pending' ? <Clock className="mr-1 inline h-3 w-3" /> : <XCircle className="mr-1 inline h-3 w-3" />}
                    {e.status}
                  </Badge>
                ) : '—'}
              </td>
              <td className="px-6 py-3 text-slate-400">{e.title}</td>
            </tr>
          ))}
        </Table>
      </Card>

      {selected && (
        <Modal title={selected.kind === 'withdrawal' ? 'Withdrawal Details' : 'Balance Transaction'} onClose={() => setSelected(null)}>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-slate-400">Seller</span><span className="font-medium text-slate-100">{selected.email}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Date</span><span className="text-slate-200">{new Date(selected.created_at).toLocaleString()}</span></div>
            {selected.kind === 'withdrawal' ? (
              <>
                <div className="flex justify-between"><span className="text-slate-400">Amount</span><span className="font-semibold text-slate-100">{formatUsd(selected.amount)}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Status</span><Badge tone={selected.status === 'approved' ? 'green' : selected.status === 'pending' ? 'amber' : 'red'}>{selected.status}</Badge></div>
                <div><span className="text-slate-400">Wallet address</span><p className="mt-1 break-all rounded-lg bg-slate-800 px-3 py-2 font-mono text-xs text-slate-200">{selected.wallet}</p></div>
              </>
            ) : (
              <>
                <div className="flex justify-between"><span className="text-slate-400">Reason</span><span className="text-slate-200">{selected.reason}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Amount</span><span className={'font-semibold ' + (selected.amount >= 0 ? 'text-emerald-400' : 'text-rose-400')}>{selected.amount >= 0 ? '+' : ''}{formatUsd(selected.amount)}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Balance after</span><span className="text-slate-200">{formatUsd(selected.balance_after ?? 0)}</span></div>
              </>
            )}
            <div className="pt-2">
              <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
