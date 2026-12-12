import type { ReactNode, InputHTMLAttributes, ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={'card-lift rounded-xl border border-slate-800 bg-slate-900/80 shadow-[0_18px_45px_-18px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-sm ' + className}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-4">
      <div>
        <h3 className="font-semibold text-slate-100">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ label, value, icon, tone = 'default' }: { label: string; value: string; icon: ReactNode; tone?: 'default' | 'success' | 'warning' }) {
  const tones = {
    default: 'bg-slate-800 text-slate-300',
    success: 'bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20',
    warning: 'bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/20',
  };
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-400">{label}</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-100">{value}</p>
        </div>
        <div className={'flex h-11 w-11 items-center justify-center rounded-lg ' + tones[tone]}>{icon}</div>
      </div>
    </Card>
  );
}

export function Input({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-300">{label}</span>
      <input
        {...props}
        className="w-full rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
      />
    </label>
  );
}

export function Textarea({ label, ...props }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-300">{label}</span>
      <textarea
        {...props}
        className="w-full rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
      />
    </label>
  );
}

export function Button({ children, variant = 'primary', loading, className = '', ...props }:
  { children: ReactNode; variant?: 'primary' | 'secondary' | 'danger'; loading?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const variants = {
    primary: 'bg-gradient-to-r from-emerald-600 to-cyan-600 text-white hover:from-emerald-500 hover:to-cyan-500 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.5)] focus:ring-emerald-500/40',
    secondary: 'bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:border-slate-600 focus:ring-slate-600/40',
    danger: 'bg-rose-600/90 text-white hover:bg-rose-500 shadow-[0_8px_24px_-8px_rgba(244,63,94,0.4)] focus:ring-rose-500/40',
  };
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium outline-none transition focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ' + variants[variant] + ' ' + className}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Badge({ tone, children }: { tone: 'green' | 'red' | 'amber' | 'slate' | 'blue'; children: ReactNode }) {
  const tones = {
    green: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30',
    red: 'bg-rose-500/10 text-rose-300 ring-rose-500/30',
    amber: 'bg-amber-500/10 text-amber-300 ring-amber-500/30',
    slate: 'bg-slate-800 text-slate-300 ring-slate-700',
    blue: 'bg-sky-500/10 text-sky-300 ring-sky-500/30',
  };
  return (
    <span className={'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ' + tones[tone]}>
      {children}
    </span>
  );
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-400">
            {head.map(h => <th key={h} className="px-6 py-3 font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60">{children}</tbody>
      </table>
    </div>
  );
}

export function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-6 py-10 text-center text-sm text-slate-400">{text}</td>
    </tr>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <h3 className="mb-4 text-lg font-semibold text-slate-100">{title}</h3>
        {children}
      </div>
    </div>
  );
}
