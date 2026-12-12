import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, KeySquare, Bell, CheckCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import type { AppNotification } from '@/types';

export default function Layout({ children, nav }: { children: ReactNode; nav: { to: string; label: string }[] }) {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifs, setNotifs] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [showBell, setShowBell] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  const loadNotifs = async () => {
    if (!profile) return;
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(30);
    const list = data ?? [];
    setNotifs(list);
    setUnread(list.filter(n => !n.read).length);
  };

  useEffect(() => { loadNotifs(); }, [profile]);

  // poll for new notifications every 15s
  useEffect(() => {
    const t = setInterval(loadNotifs, 15000);
    return () => clearInterval(t);
  }, [profile]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setShowBell(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const markAllRead = async () => {
    if (!profile) return;
    await supabase.from('notifications').update({ read: true }).eq('user_id', profile.id).eq('read', false);
    loadNotifs();
  };

  const clickNotif = async (n: AppNotification) => {
    if (!n.read) await supabase.from('notifications').update({ read: true }).eq('id', n.id);
    loadNotifs();
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600">
              <KeySquare className="h-4 w-4 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-100">KeyForge</span>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative" ref={bellRef}>
              <button
                onClick={() => setShowBell(v => !v)}
                className="relative rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
                title="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>
              {showBell && (
                <div className="absolute right-0 top-11 w-80 rounded-xl border border-slate-800 bg-slate-900 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
                    <span className="text-sm font-semibold text-slate-100">Notifications</span>
                    {unread > 0 && (
                      <button onClick={markAllRead} className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300">
                        <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {notifs.length === 0 && <p className="px-4 py-6 text-center text-xs text-slate-400">No notifications yet</p>}
                    {notifs.map(n => (
                      <button
                        key={n.id}
                        onClick={() => clickNotif(n)}
                        className={'flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-800/60 ' + (n.read ? 'opacity-50' : '')}
                      >
                        <span className={'mt-1.5 h-2 w-2 shrink-0 rounded-full ' + (n.read ? 'bg-slate-600' : 'bg-emerald-500')} />
                        <span>
                          <span className="block text-sm text-slate-200">{n.message}</span>
                          <span className="mt-0.5 block text-[11px] text-slate-400">{new Date(n.created_at).toLocaleString()}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <span className="hidden text-sm text-slate-400 sm:block">{profile?.email}</span>
            <button
              onClick={async () => { await signOut(); navigate('/'); }}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {nav.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                'whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition ' +
                (isActive ? 'bg-emerald-500/10 text-emerald-300 ring-1 ring-inset ring-emerald-500/20' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200')
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
