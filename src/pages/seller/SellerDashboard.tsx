import { useEffect, useRef, useState } from 'react';
import { Wallet, FileJson, Clock, Activity, Coins, Zap, Megaphone } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { StatCard, Card, CardHeader, Table, EmptyRow, Badge } from '@/components/ui';
import { formatUsd } from '@/lib/utils';
import { formatDuration } from '@/lib/time';
import { useAuth } from '@/contexts/AuthContext';
import type { SellerFile, Announcement } from '@/types';

type Earnings = {
  usage_usd: number;
  rate_per_100: number;
  earnings_usd: number;
  next_milestone_at: number;
};

export default function SellerDashboard() {
  const [files, setFiles] = useState<SellerFile[]>([]);
  const [earn, setEarn] = useState<Earnings | null>(null);
  const [tick, setTick] = useState(0);
  const [requests, setRequests] = useState(0);
  const [tokens, setTokens] = useState(0);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const reqAccum = useRef(0);
  const { profile } = useAuth();

  const loadEarnings = async () => {
    if (!profile) return;
    const { data } = await supabase.rpc('seller_earnings');
    if (data) setEarn(data as Earnings);
  };

  useEffect(() => {
    if (!profile) return;
    supabase.from('seller_files').select('*').eq('seller_id', profile.id)
      .then(({ data }) => setFiles(data ?? []));
    loadEarnings();
    supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(5)
      .then(({ data }) => setAnnouncements(data ?? []));
  }, [profile]);

  useEffect(() => {
    const t = setInterval(() => {
      setTick(v => v + 1);
      // simulated live traffic: ~100k tokens/min, 50 requests/min
      setTokens(v => v + 1400 + Math.floor(Math.random() * 600));
      reqAccum.current += 50 / 60;
      if (reqAccum.current >= 1) {
        reqAccum.current -= 1;
        setRequests(v => v + 1);
      }
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const liveSeconds = (f: SellerFile) => {
    if (f.status !== 'active' || !f.activated_at) return Number(f.active_seconds ?? 0);
    return Number(f.active_seconds ?? 0) + Math.floor((Date.now() - new Date(f.activated_at).getTime()) / 1000);
  };

  const fmtCompact = (n: number) =>
    n >= 1_000_000 ? (n / 1_000_000).toFixed(1) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n);

  const activeCount = files.filter(f => f.status === 'active').length;
  const totalActiveTime = files.reduce((s, f) => s + liveSeconds(f), 0);

  const usage = Number(earn?.usage_usd ?? 0);
  const rate = Number(earn?.rate_per_100 ?? 3);
  const earned = Number(earn?.earnings_usd ?? 0);
  const milestone = Number(earn?.next_milestone_at ?? 100);
  const pct = Math.min(100, Math.round((usage % 100 === 0 && usage > 0 ? 100 : (usage % 100)) + 0));

  return (
    <div className="space-y-6">
      {announcements.length > 0 && (
        <Card className="border-sky-500/30 bg-sky-500/10 p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
              <Megaphone className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              {announcements.map(a => (
                <div key={a.id}>
                  <p className="text-sm font-semibold text-slate-100">{a.title}</p>
                  <p className="whitespace-pre-wrap text-sm text-slate-400">{a.body}</p>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Wallet Balance" value={formatUsd(profile?.balance_usd)} icon={<Wallet className="h-5 w-5" />} tone="success" />
        <StatCard label="JSON Files" value={String(files.length)} icon={<FileJson className="h-5 w-5" />} />
        <StatCard label="Active Files" value={String(activeCount)} icon={<Activity className="h-5 w-5" />} tone="warning" />
        <StatCard label="Total Active Time" value={formatDuration(totalActiveTime)} icon={<Clock className="h-5 w-5" />} />
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="relative flex h-11 w-11 items-center justify-center">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-30" />
              <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                <Zap className="h-5 w-5" />
              </span>
            </div>
            <div>
              <p className="text-sm font-medium text-slate-400">Live Traffic</p>
              <p className="text-xs text-emerald-400">simulated · updates every second</p>
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-400">Requests</p>
            <p className="text-xl font-bold tabular-nums text-slate-100">{requests}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Tokens</p>
            <p className="text-xl font-bold tabular-nums text-slate-100">{fmtCompact(tokens)}</p>
          </div>
          <div className="ml-auto text-right">
            <p className="text-xs text-slate-400">Rate</p>
            <p className="text-sm font-semibold text-slate-300">~100k tokens/min</p>
            <p className="text-xs text-slate-400">50 req/min · unlimited</p>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={'flex h-11 w-11 items-center justify-center rounded-lg ' + (earned > 0 ? 'bg-amber-500/10 text-amber-400' : 'bg-slate-800 text-slate-400')}>
              <Coins className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-slate-400">Your Earnings</p>
              {usage >= 100 ? (
                <>
                  <p className="text-2xl font-bold tracking-tight text-slate-100">{formatUsd(earned)}</p>
                  <p className="text-xs text-slate-400">{formatUsd(usage)} GCP usage × {formatUsd(rate)} per $100</p>
                </>
              ) : (
                <>
                  <p className="text-2xl font-bold tracking-tight text-slate-400">{formatUsd(0)}</p>
                  <p className="text-xs text-slate-400">Earnings start after {formatUsd(100)} of real usage — you are at {formatUsd(usage)}</p>
                </>
              )}
            </div>
          </div>
          <div className="hidden w-64 sm:block">
            <div className="h-2 w-full rounded-full bg-slate-800">
              <div className="h-2 rounded-full bg-amber-400 transition-all" style={{ width: (usage >= 100 ? 100 : pct) + '%' }} />
            </div>
            <p className="mt-1.5 text-right text-xs text-slate-400">
              {usage >= 100
                ? 'next ' + formatUsd(rate) + ' at ' + formatUsd(milestone) + ' usage'
                : formatUsd(100 - usage) + ' to go'}
            </p>
          </div>
        </div>
        {earned > 0 && (
          <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
            Earnings are added to your withdrawable wallet balance by the admin as milestones complete.
          </p>
        )}
      </Card>

      <Card>
        <CardHeader title="My Files" subtitle="Time is counted while the admin keeps a file active" />
        <Table head={['File', 'Status', 'Active Time', 'Uploaded']}>
          {files.length === 0 && <EmptyRow colSpan={4} text="No files yet — upload your first credential JSON" />}
          {files.map(f => (
            <tr key={f.id} className="text-slate-300">
              <td className="px-6 py-3 font-medium text-slate-100">{f.name}</td>
              <td className="px-6 py-3"><Badge tone={f.status === 'active' ? 'green' : f.status === 'pending' ? 'amber' : 'red'}>{f.status}</Badge></td>
              <td className="px-6 py-3 font-mono text-xs">{formatDuration(liveSeconds(f))}</td>
              <td className="px-6 py-3 text-sm text-slate-400">{new Date(f.created_at).toLocaleDateString()}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
