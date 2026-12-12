import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Table, EmptyRow, Badge } from '@/components/ui';
import { formatUsd, formatDate } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import type { BalanceTransaction } from '@/types';

export default function SellerHistory() {
  const [rows, setRows] = useState<BalanceTransaction[]>([]);
  const { profile } = useAuth();

  useEffect(() => {
    if (!profile) return;
    supabase.from('balance_transactions').select('*').eq('user_id', profile.id)
      .order('created_at', { ascending: false }).limit(200)
      .then(({ data }) => setRows(data ?? []));
  }, [profile]);

  return (
    <Card>
      <CardHeader title="Balance History" subtitle="Every credit and debit on your wallet" />
      <Table head={['Type', 'Amount', 'Balance After', 'Reason', 'Date']}>
        {rows.length === 0 && <EmptyRow colSpan={5} text="No transactions yet" />}
        {rows.map(t => {
          const credit = Number(t.delta) > 0;
          return (
            <tr key={t.id} className="text-slate-300">
              <td className="px-6 py-3">
                <span className={'inline-flex items-center gap-1.5 text-sm font-medium ' + (credit ? 'text-emerald-400' : 'text-rose-400')}>
                  {credit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                  {credit ? 'Credit' : 'Debit'}
                </span>
              </td>
              <td className="px-6 py-3 font-semibold text-slate-100">{credit ? '+' : ''}{formatUsd(Number(t.delta))}</td>
              <td className="px-6 py-3 text-sm text-slate-400">{formatUsd(Number(t.balance_after))}</td>
              <td className="px-6 py-3"><Badge tone="slate">{t.reason}</Badge></td>
              <td className="px-6 py-3 text-sm text-slate-400">{formatDate(t.created_at)}</td>
            </tr>
          );
        })}
      </Table>
      <div className="flex items-center gap-2 px-6 pb-4 text-xs text-slate-400">
        <Wallet className="h-3.5 w-3.5" /> Current balance: {formatUsd(profile?.balance_usd)}
      </div>
    </Card>
  );
}
