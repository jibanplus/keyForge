import { useEffect, useState } from 'react';
import { Users, FileKey2, DollarSign, TrendingUp, Percent } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { StatCard, Card, CardHeader, Table, EmptyRow, Badge, Button } from '@/components/ui';
import { formatUsd, formatDate } from '@/lib/utils';
import type { Profile, UsageLog } from '@/types';

export default function AdminOverview() {
  const [sellers, setSellers] = useState<Profile[]>([]);
  const [usage, setUsage] = useState<UsageLog[]>([]);
  const [totals, setTotals] = useState({ charged: 0, cost: 0, count: 0 });
  const [rate, setRate] = useState(3);

  const loadRate = async () => {
    const { data } = await supabase.rpc('get_earnings_rate');
    if (data !== null) setRate(Number(data));
  };

  useEffect(() => { loadRate(); }, []);

  const changeRate = async () => {
    const input = prompt('Seller earning per $100 of real GCP usage (USD):', String(rate));
    if (input === null) return;
    const v = Number(input);
    if (Number.isNaN(v) || v <= 0) { alert('Invalid rate'); return; }
    const { error } = await supabase.rpc('admin_set_earnings_rate', { p_rate: v });
    if (error) { alert('Could not update the rate. Please try again.'); return; }
    setRate(v);
  };

  useEffect(() => {
    supabase.from('profiles').select('*').eq('role', 'seller').order('created_at', { ascending: false }).then(({ data }) => setSellers(data ?? []));
    supabase.from('usage_logs').select('*').order('created_at', { ascending: false }).limit(200).then(({ data }) => {
      const logs = data ?? [];
      setUsage(logs);
      setTotals({
        charged: logs.reduce((s, l) => s + Number(l.charged_usd ?? 0), 0),
        cost: logs.reduce((s, l) => s + Number(l.cost_usd ?? 0), 0),
        count: logs.length,
      });
    });
  }, []);

  const grossProfit = totals.charged - totals.cost;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Sellers" value={String(sellers.length)} icon={<Users className="h-5 w-5" />} />
        <StatCard label="Requests" value={String(totals.count)} icon={<TrendingUp className="h-5 w-5" />} />
        <StatCard label="Buyer Spend" value={formatUsd(totals.charged)} icon={<DollarSign className="h-5 w-5" />} tone="success" />
        <StatCard label="Gross Profit" value={formatUsd(grossProfit)} icon={<FileKey2 className="h-5 w-5" />} tone="warning" />
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
              <Percent className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-slate-400">Seller Earnings Rate</p>
              <p className="text-xl font-bold text-slate-100">{formatUsd(rate)} per $100 GCP usage</p>
              <p className="text-xs text-slate-400">Seller earnings appear after a seller passes $100 of real usage</p>
            </div>
          </div>
          <Button variant="secondary" onClick={changeRate}>Change Rate</Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="Sellers" subtitle="Balances, status and per-seller earnings" />
        <Table head={['Email', 'Balance', 'Status', 'Joined']}>
          {sellers.length === 0 && <EmptyRow colSpan={4} text="No sellers yet" />}
          {sellers.map(b => (
            <tr key={b.id} className="text-slate-300">
              <td className="px-6 py-3 font-medium text-slate-100">{b.email}</td>
              <td className="px-6 py-3">{formatUsd(b.balance_usd)}</td>
              <td className="px-6 py-3"><Badge tone={b.status === 'active' ? 'green' : 'red'}>{b.status}</Badge></td>
              <td className="px-6 py-3">{formatDate(b.created_at)}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card>
        <CardHeader title="Recent Usage" subtitle="Latest 200 requests across all sellers" />
        <Table head={['Time', 'Model', 'Tokens', 'Cost', 'Charged', 'Status']}>
          {usage.length === 0 && <EmptyRow colSpan={6} text="No usage yet" />}
          {usage.slice(0, 25).map(l => (
            <tr key={l.id} className="text-slate-300">
              <td className="px-6 py-3 text-xs text-slate-400">{new Date(l.created_at).toLocaleString()}</td>
              <td className="px-6 py-3 font-mono text-xs">{l.model}</td>
              <td className="px-6 py-3">{(l.prompt_tokens ?? 0) + (l.completion_tokens ?? 0)}</td>
              <td className="px-6 py-3">{formatUsd(l.cost_usd ?? 0)}</td>
              <td className="px-6 py-3">{formatUsd(l.charged_usd ?? 0)}</td>
              <td className="px-6 py-3"><Badge tone={l.status === 'success' ? 'green' : 'red'}>{l.status}</Badge></td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
