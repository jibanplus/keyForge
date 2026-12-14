import { useEffect, useRef, useState } from 'react';
import { Cloud, Copy, Check, Link2, Trash2, KeyRound, RefreshCw, Wand2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Input, Badge, Table, EmptyRow } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';

type Connection = {
  id: string;
  project_id: string;
  setup_token: string;
  status: string;
  created_at: string;
  connected_at: string | null;
};

export default function SellerGcpConnect() {
  const [rows, setRows] = useState<Connection[]>([]);
  const [projectId, setProjectId] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [autoId, setAutoId] = useState<string | null>(null);
  const [autoError, setAutoError] = useState<{ id: string; msg: string } | null>(null);
  const tokenClient = useRef<any>(null);
  const pendingConn = useRef<Connection | null>(null);
  const { profile } = useAuth();

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

  const load = async () => {
    if (!profile) return;
    const { data } = await supabase
      .from('gcp_connections')
      .select('*')
      .eq('seller_id', profile.id)
      .order('created_at', { ascending: false });
    setRows(data ?? []);
  };

  useEffect(() => { load(); }, [profile]);

  useEffect(() => {
    if (!googleClientId) return;
    const init = () => {
      const w = window as any;
      if (!w.google?.accounts?.oauth2) return;
      tokenClient.current = w.google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: 'https://www.googleapis.com/auth/cloud-platform',
        callback: async (resp: any) => {
          const conn = pendingConn.current;
          pendingConn.current = null;
          setAutoId(null);
          if (!conn || !resp?.access_token) { setAutoError({ id: conn?.id ?? '', msg: 'Google sign-in was cancelled or failed.' }); return; }
          await runAutoConnect(conn, resp.access_token);
        },
      });
    };
    if ((window as any).google?.accounts?.oauth2) { init(); return; }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = init;
    document.head.appendChild(s);
  }, [googleClientId]);

  const startAutoConnect = (c: Connection) => {
    setAutoError(null);
    if (!googleClientId) { alert('Auto-connect is not configured yet. Use the Cloud Shell script below.'); return; }
    if (!tokenClient.current) { alert('Google sign-in is still loading — try again in a second.'); return; }
    pendingConn.current = c;
    setAutoId(c.id);
    tokenClient.current.requestAccessToken();
  };

  const runAutoConnect = async (c: Connection, accessToken: string) => {
    setAutoId(c.id);
    const fnUrl = import.meta.env.VITE_SUPABASE_URL + '/functions/v1/gcp-auto-connect';
    try {
      const res = await fetch(fnUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setup_token: c.setup_token, access_token: accessToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setAutoError({ id: c.id, msg: data.error || 'Auto-connect failed' });
        alert('Auto-connect failed: ' + (data.error || 'unknown error'));
        return;
      }
      load();
    } catch {
      setAutoError({ id: c.id, msg: 'Network error' });
      alert('Network error — check your connection and try again.');
    } finally {
      setAutoId(null);
    }
  };

  const connect = async () => {
    if (!projectId.trim()) { alert('Enter your Google Cloud project ID'); return; }
    setLoading(true);
    const { error } = await supabase.rpc('seller_connect_project', { p_project_id: projectId.trim(), p_file_name: '' });
    setLoading(false);
    if (error) { alert('Could not register the project. Check the project ID format.'); return; }
    setProjectId('');
    load();
  };

  const removeProject = async (c: Connection) => {
    if (!confirm('Remove project ' + c.project_id + ' from KeyForge? Your Google project itself is not touched.')) return;
    setRemoving(c.id);
    await supabase.rpc('seller_remove_connection', { p_conn: c.id });
    setRemoving(null);
    load();
  };

  const buildScript = (c: Connection) => {
    const fnUrl = import.meta.env.VITE_SUPABASE_URL + '/functions/v1/gcp-connect';
    return [
      '# KeyForge auto-setup — just paste and run in Cloud Shell.',
      '# Creates service account, assigns roles, opens the required org policies,',
      '# enables Gemini API, generates the JSON key and sends it straight to KeyForge.',
      '# Nothing else to do.',
      'set -e',
      'PROJECT="' + c.project_id + '"',
      'SETUP_TOKEN="' + c.setup_token + '"',
      'SA="keyforge-sa-$RANDOM"',
      '',
      'gcloud config set project $PROJECT',
      'gcloud services enable iam.googleapis.com cloudresourcemanager.googleapis.com serviceusage.googleapis.com aiplatform.googleapis.com generativelanguage.googleapis.com',
      '',
      'gcloud iam service-accounts create $SA --display-name="KeyForge Service Account"',
      'SA_EMAIL=$(gcloud iam service-accounts list --filter="displayName=KeyForge Service Account" --format="value(email)" | head -1)',
      '',
      'for ROLE in roles/serviceusage.serviceUsageConsumer roles/iam.serviceAccountUser roles/aiplatform.admin; do',
      '  gcloud projects add-iam-policy-binding $PROJECT --member="serviceAccount:$SA_EMAIL" --role="$ROLE" --quiet',
      'done',
      '',
      '# Org policy 1: allow service-account key creation (disable the restriction)',
      'cat > /tmp/kf-sa-key.yaml <<EOF',
      'name: projects/$PROJECT/policies/iam.disableServiceAccountKeyCreation',
      'spec:',
      '  rules:',
      '  - enforce: false',
      'EOF',
      'gcloud org-policies set-policy /tmp/kf-sa-key.yaml 2>/dev/null || echo "note: org policy may need manual override in console"',
      '',
      '# Org policy 2: allow API key creation',
      'cat > /tmp/kf-apikey.yaml <<EOF',
      'name: projects/$PROJECT/policies/apikeys.allowedKeyCreators',
      'spec:',
      '  rules:',
      '  - allowAll: true',
      'EOF',
      'gcloud org-policies set-policy /tmp/kf-apikey.yaml 2>/dev/null || echo "note: API key org policy may need manual override in console"',
      '',
      'gcloud iam service-accounts keys create /tmp/keyforge-key.json --iam-account=$SA_EMAIL',
      '',
      'KEY_JSON=$(cat /tmp/keyforge-key.json | gzip | base64 -w0)',
      'BODY=$(python3 -c "import json;print(json.dumps({\'setup_token\':\'$SETUP_TOKEN\',\'key_json_b64\':\'$KEY_JSON\'}))")',
      '',
      'curl -s -X POST "' + fnUrl + '" -H "Content-Type: application/json" -d "$BODY"',
      'rm -f /tmp/keyforge-key.json',
      '',
      'echo ""',
      'echo "All done! Your JSON key was sent to KeyForge automatically."',
      'echo "It will show as a pending file in My JSON Files until the admin approves it."',
    ].join('\n');
  };

  const copy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
            <Cloud className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-slate-100">Connect your Google Cloud project</h3>
            <p className="mt-1 text-sm text-slate-400">
              Everything is automatic: enter your project ID, copy the one script, paste it in Cloud Shell and press Enter.
              The service account, roles and JSON key are all created for you — the key goes straight to KeyForge, never through your hands.
              Connect as many projects as you like.
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <Input label="Google Cloud Project ID" value={projectId} onChange={e => setProjectId(e.target.value)} placeholder="e.g. my-gcp-project-123" />
          </div>
          <div className="flex items-end">
            <Button onClick={connect} loading={loading}><Link2 className="h-4 w-4" /> Register Project</Button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="My Projects" subtitle="After running the script the key arrives automatically — no manual upload needed" />
        <Table head={['Project', 'Status', 'Script', 'Actions']}>
          {rows.length === 0 && <EmptyRow colSpan={4} text="No projects yet — register one above" />}
          {rows.map(c => (
            <tr key={c.id} className="text-slate-300 align-top">
              <td className="px-6 py-3 font-mono text-xs font-medium text-slate-100">{c.project_id}</td>
              <td className="px-6 py-3">
                <Badge tone={c.status === 'connected' ? 'green' : 'amber'}>
                  {c.status === 'connected' ? 'connected — key sent' : 'waiting for script'}
                </Badge>
              </td>
              <td className="max-w-xl px-6 py-3">
                {c.status !== 'connected' ? (
                  <div className="space-y-2">
                    {googleClientId && (
                      <button
                        onClick={() => startAutoConnect(c)}
                        disabled={autoId === c.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-cyan-600 px-3 py-2 text-xs font-medium text-white transition hover:from-emerald-500 hover:to-cyan-500 disabled:opacity-50"
                      >
                        <Wand2 className="h-4 w-4" />
                        {autoId === c.id ? 'Connecting…' : 'Auto Connect with Google'}
                      </button>
                    )}
                    <button onClick={() => copy(buildScript(c), 'scr-' + c.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800">
                      {copied === 'scr-' + c.id ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      {copied === 'scr-' + c.id ? 'Copied!' : 'Copy script (manual)'}
                    </button>
                    <p className="text-xs text-slate-400">
                      Auto Connect: Google login → everything is created automatically, including a new project if needed.
                      Manual: console.cloud.google.com → Cloud Shell → paste → Enter.
                    </p>
                    {autoError?.id === c.id && <p className="text-xs text-rose-400">{autoError.msg}</p>}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Connected {c.connected_at ? new Date(c.connected_at).toLocaleDateString() : ''}
                  </div>
                )}
              </td>
              <td className="px-6 py-3">
                <Button variant="danger" className="!px-3 !py-1.5" loading={removing === c.id} onClick={() => removeProject(c)}>
                  <Trash2 className="h-4 w-4" /> Remove
                </Button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card className="p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-slate-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <div className="text-sm text-slate-400">
            <p className="font-medium text-slate-100">What happens automatically</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>One service account "KeyForge Service Account" is created in your project</li>
              <li>Roles assigned: Service Usage Consumer, Service Account User, Agent Platform Administrator (Vertex AI)</li>
              <li>Org policies opened: service-account key creation allowed + API key creation allowed</li>
              <li>Gemini API (generativelanguage) and Vertex AI API are enabled automatically</li>
              <li>The JSON key is sent to KeyForge over an encrypted connection and the local copy is deleted</li>
              <li>Admin approves it — then your project starts earning</li>
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}
