import { useEffect, useState } from 'react';
import { ShieldOff, ShieldCheck, Plus, Minus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Table, EmptyRow, Badge, Button } from '@/components/ui';
import { formatUsd, formatDate } from '@/lib/utils';
import type { Profile } from '@/types';

export default function AdminUsers() {
  const [users, setUsers] = useState<Profile[]>([]);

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

  return (
    <Card>
      <CardHeader title="All Sellers" subtitle="Suspend accounts, add wallet funds or adjust balances" />
      <Table head={['Email', 'Role', 'Balance', 'Status', 'Joined', 'Actions']}>
        {users.length === 0 && <EmptyRow colSpan={6} text="No sellers yet" />}
        {users.map(u => (
          <tr key={u.id} className="text-slate-300">
            <td className="px-6 py-3 font-medium text-slate-100">{u.email}</td>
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
    </Card>
  );
}
