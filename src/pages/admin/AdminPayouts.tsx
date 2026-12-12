import { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Table, EmptyRow, StatCard } from '@/components/ui';
import { formatUsd } from '@/lib/utils';
import type { Provider, UsageLog } from '@/types';

export default function AdminPayouts() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [usage, setUsage] = useState<UsageLog[]>([]);

  useEffect(() => {
    supabase.from('providers').select('*').then(({ data }) => setProviders(data ?? []));
    supabase.from('usage_logs').select('id, provider_id, cost_usd, status').eq('status', 'success').then(({ data }) => setUsage((data ?? []) as UsageLog[]));
  }, []);

  const payableByProvider = new Map<string, number>();
  for (const l of usage) {
    if (!l.provider_id) continue;
    payableByProvider.set(l.provider_id, (payableByProvider.get(l.provider_id) ?? 0) + Number(l.cost_usd ?? 0));
  }

  const totalPayable = providers.reduce((s, p) => s + (payableByProvider.get(p.id) ?? 0), 0);
  const totalSpent = providers.reduce((s, p) => s + Number(p.total_spent_usd ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Total Payable to JSON Owners" value={formatUsd(totalPayable)} icon={<Wallet className="h-5 w-5" />} tone="warning" />
        <StatCard label="Lifetime Provider Spend" value={formatUsd(totalSpent)} icon={<Wallet className="h-5 w-5" />} />
      </div>

      <Card>
        <CardHeader title="JSON Owner Payouts" subtitle="Real provider cost per account, what you owe each owner" />
        <Table head={['Provider Account', 'Owner', 'Real Cost (Payable)', 'Status']}>
          {providers.length === 0 && <EmptyRow colSpan={4} text="No providers yet" />}
          {providers.map(p => (
            <tr key={p.id} className="text-slate-700">
              <td className="px-6 py-3 font-medium text-slate-900">{p.name}</td>
              <td className="px-6 py-3">{p.owner_name}</td>
              <td className="px-6 py-3 font-semibold">{formatUsd(payableByProvider.get(p.id) ?? 0)}</td>
              <td className="px-6 py-3">{p.status}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
