import { useEffect, useState } from 'react';
import { ShieldOff, ShieldCheck, Plus, Minus, Trash2, UserRound, ArrowDownToLine } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Table, EmptyRow, Badge, Button, Modal } from '@/components/ui';
import { formatUsd, formatDate } from '@/lib/utils';
import type { Profile, BalanceTransaction } from '@/types';

export default function AdminUsers() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [history, setHistory] = useState<BalanceTransaction[]>([]);
  const [filter, setFilter] = useState<'all' | 'credit' | 'debit'>('all');

  const load = async () => {
    const { data } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    setUsers(data ?? []);
  };

  useEffect(() => { load(); }, []);

  const toggleStatus = async (u: Profile) => {
    const next = u.status === 'active' ? 'suspended' : 'active';
    const { error } = await supabase.rpc('admin_set_seller_status', { p_user: u.id, p_status: next });
    if (error) alert('Could not update this user. Please try again.');
    load();
  };

  const adjustBalance = async (u: Profile) => {
    const input = prompt('Adjust balance for ' + u.email + '\nEnter new balance in USD:', String(u.balance_usd));
    if (input === null) return;
    const v = Number(input);
    if (Number.isNaN(v) || v < 0) { alert('Invalid amount'); return; }
    const { error } = await supabase.rpc('admin_set_seller_balance', { p_user: u.id, p_balance: v });
    if (error) alert('Could not update the balance. Please try again.');
    load();
  };

  const deleteUser = async (u: Profile) => {
    if (!confirm('Permanently delete ' + u.email + '?\nThis removes their login account and all their files, connections and history. This cannot be undone.')) return;
    const { error } = await supabase.rpc('admin_delete_user', { p_user: u.id });
    if (error) { alert('Could not delete this user. ' + error.message); return; }
    load();
  };

  const addFunds = async (u: Profile, sign: 1 | -1) => {
    const input = prompt((sign > 0 ? 'Add' : 'Deduct') + ' funds for ' + u.email + '\nEnter amount in USD:', '');
    if (input === null) return;
    const v = Number(input);
    if (Number.isNaN(v) || v <= 0) { alert('Invalid amount'); return; }
    const { error } = await supabase.rpc('admin_add_seller_balance', { p_user: u.id, p_delta: sign * v });
    if (error) alert('Could not update the balance. Please try again.');
    load();
  };

  const openUser = async (u: Profile) => {
    setSelected(u);
    setFilter('all');
    const { data } = await supabase
      .from('balance_transactions')
      .select('*')
      .eq('user_id', u.id)
      .order('created_at', { ascending: false });
    setHistory(data ?? []);
  };

  const filteredHistory = history.filter(t =>
    filter === 'all' ? true : filter === 'credit' ? t.delta > 0 : t.delta < 0
  );

  return (
    <Card>
      <CardHeader title="All Sellers" subtitle="Suspend accounts, add wallet funds or adjust balances" />
      <Table head={['Email', 'Role', 'Balance', 'Status', 'Joined', 'Actions']}>
        {users.length === 0 && <EmptyRow colSpan={6} text="No sellers yet" />}
        {users.map(u => (
          <tr key={u.id} className="text-slate-300">
            <td className="px-6 py-3">
              <button onClick={() => openUser(u)} className="font-medium text-slate-100 underline decoration-dotted underline-offset-4 transition hover:text-emerald-400" title="View details">
                {u.email}
              </button>
            </td>
            <td className="px-6 py-3"><Badge tone={u.role === 'admin' ? 'blue' : 'slate'}>{u.role === 'seller' ? 'seller' : u.role}</Badge></td>
            <td className="px-6 py-3">
              <button onClick={() => adjustBalance(u)} className="underline decoration-dotted underline-offset-4 transition hover:text-emerald-400" title="Click to edit">
                {formatUsd(u.balance_usd)}
              </button>
            </td>
            <td className="px-6 py-3"><Badge tone={u.status === 'active' ? 'green' : 'red'}>{u.status}</Badge></td>
            <td className="px-6 py-3">{formatDate(u.created_at)}</td>
            <td className="px-6 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Button variant="secondary" className="!px-2.5 !py-1.5" title="Add funds" onClick={() => addFunds(u, 1)}><Plus className="h-4 w-4" /></Button>
                <Button variant="secondary" className="!px-2.5 !py-1.5" title="Deduct funds" onClick={() => addFunds(u, -1)}><Minus className="h-4 w-4" /></Button>
                {u.role !== 'admin' && (
                  <Button variant="danger" className="!px-2.5 !py-1.5" title="Delete user" onClick={() => deleteUser(u)}><Trash2 className="h-4 w-4" /></Button>
                )}
                {u.role !== 'admin' && (
                  <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => toggleStatus(u)}>
                    {u.status === 'active' ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                    {u.status === 'active' ? 'Suspend' : 'Activate'}
                  </Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>

      {selected && (
        <Modal title="Seller Details" onClose={() => setSelected(null)}>
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                <UserRound className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold text-slate-100">{selected.email}</p>
                <p className="text-xs text-slate-400">Joined {formatDate(selected.created_at)}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-800/60 p-3">
                <p className="text-xs text-slate-400">Balance</p>
                <p className="mt-0.5 font-semibold text-slate-100">{formatUsd(selected.balance_usd)}</p>
              </div>
              <div className="rounded-lg bg-slate-800/60 p-3">
                <p className="text-xs text-slate-400">Status</p>
                <p className="mt-0.5"><Badge tone={selected.status === 'active' ? 'green' : 'red'}>{selected.status}</Badge></p>
              </div>
              <div className="rounded-lg bg-slate-800/60 p-3">
                <p className="text-xs text-slate-400">Role</p>
                <p className="mt-0.5 font-medium text-slate-200">{selected.role}</p>
              </div>
              <div className="rounded-lg bg-slate-800/60 p-3">
                <p className="text-xs text-slate-400">BEP20 Wallet</p>
                <p className="mt-0.5 truncate font-mono text-xs text-slate-200">{selected.bep20_address || '—'}</p>
              </div>
            </div>

            <div>
              <div className="mb-2 flex gap-1.5">
                {(['all', 'credit', 'debit'] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={'rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ' + (filter === f ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30' : 'bg-slate-800 text-slate-400 hover:text-slate-200')}
                  >
                    {f === 'all' ? 'All' : f === 'credit' ? 'Credit' : 'Debit'}
                  </button>
                ))}
              </div>
              <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-800">
                {filteredHistory.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-400">No transactions</p>}
                {filteredHistory.map(t => (
                  <div key={t.id} className="flex items-center justify-between gap-3 border-b border-slate-800/60 px-4 py-2.5 last:border-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-slate-200">{t.reason}</p>
                      <p className="text-xs text-slate-400">{new Date(t.created_at).toLocaleString()}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={'text-sm font-semibold ' + (t.delta > 0 ? 'text-emerald-400' : 'text-rose-400')}>
                        {t.delta > 0 ? '+' : ''}{formatUsd(t.delta)}
                      </span>
                      <ArrowDownToLine className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
