import { useEffect, useState } from 'react';
import { Plus, Trash2, GraduationCap } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Button, Input, Textarea, Table, EmptyRow, Badge, Modal } from '@/components/ui';
import type { TutorialPlaylist, TutorialVideo } from '@/types';

export default function AdminTutorial() {
  const [playlists, setPlaylists] = useState<TutorialPlaylist[]>([]);
  const [videos, setVideos] = useState<TutorialVideo[]>([]);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [pForm, setPForm] = useState({ title: '', description: '' });
  const [vForm, setVForm] = useState({ playlist_id: '', title: '', video_url: '' });

  const load = async () => {
    const [p, v] = await Promise.all([
      supabase.from('tutorial_playlists').select('*').order('sort_order'),
      supabase.from('tutorial_videos').select('*').order('sort_order'),
    ]);
    setPlaylists(p.data ?? []);
    setVideos(v.data ?? []);
  };

  useEffect(() => { load(); }, []);

  const addPlaylist = async () => {
    if (!pForm.title.trim()) { alert('Enter a playlist name'); return; }
    const { error } = await supabase.from('tutorial_playlists').insert({
      title: pForm.title.trim(), description: pForm.description.trim() || null,
      sort_order: playlists.length,
    });
    if (error) { alert(error.message); return; }
    setShowPlaylist(false); setPForm({ title: '', description: '' }); load();
  };

  const addVideo = async () => {
    if (!vForm.playlist_id || !vForm.title.trim() || !vForm.video_url.trim()) { alert('Fill all fields'); return; }
    const { error } = await supabase.from('tutorial_videos').insert({
      playlist_id: vForm.playlist_id, title: vForm.title.trim(), video_url: vForm.video_url.trim(),
      sort_order: videos.filter(v => v.playlist_id === vForm.playlist_id).length,
    });
    if (error) { alert(error.message); return; }
    setShowVideo(false); setVForm({ playlist_id: '', title: '', video_url: '' }); load();
  };

  const removePlaylist = async (p: TutorialPlaylist) => {
    if (!confirm('Delete playlist "' + p.title + '" and all its videos?')) return;
    await supabase.from('tutorial_playlists').delete().eq('id', p.id);
    load();
  };

  const removeVideo = async (v: TutorialVideo) => {
    if (!confirm('Delete video "' + v.title + '"?')) return;
    await supabase.from('tutorial_videos').delete().eq('id', v.id);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400"><GraduationCap className="h-5 w-5" /></div>
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Tutorial Manager</h2>
            <p className="text-sm text-slate-400">Playlists and videos sellers see on the Tutorial page</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => { setVForm({ ...vForm, playlist_id: playlists[0]?.id ?? '' }); setShowVideo(true); }} disabled={playlists.length === 0}>
            <Plus className="h-4 w-4" /> Add Video
          </Button>
          <Button onClick={() => setShowPlaylist(true)}><Plus className="h-4 w-4" /> Add Playlist</Button>
        </div>
      </div>

      {playlists.map(p => (
        <Card key={p.id}>
          <CardHeader
            title={p.title}
            subtitle={p.description ?? 'Playlist'}
            action={<Button variant="danger" className="!px-3 !py-1.5" onClick={() => removePlaylist(p)}><Trash2 className="h-4 w-4" /></Button>}
          />
          <Table head={['Video', 'URL', 'Added', '']}>
            {videos.filter(v => v.playlist_id === p.id).length === 0 && <EmptyRow colSpan={4} text="No videos in this playlist" />}
            {videos.filter(v => v.playlist_id === p.id).map(v => (
              <tr key={v.id} className="text-slate-300">
                <td className="px-6 py-3 font-medium text-slate-100">{v.title}</td>
                <td className="max-w-xs truncate px-6 py-3 font-mono text-xs text-slate-400">{v.video_url}</td>
                <td className="px-6 py-3 text-sm text-slate-400">{new Date(v.created_at).toLocaleDateString()}</td>
                <td className="px-6 py-3 text-right">
                  <Button variant="danger" className="!px-3 !py-1.5" onClick={() => removeVideo(v)}><Trash2 className="h-4 w-4" /></Button>
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      ))}
      {playlists.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Create your first playlist (e.g. "Account Create", "Project Create")</Card>}

      {showPlaylist && (
        <Modal title="New Playlist" onClose={() => setShowPlaylist(false)}>
          <div className="space-y-4">
            <Input label="Playlist Name" value={pForm.title} onChange={e => setPForm({ ...pForm, title: e.target.value })} placeholder="e.g. Getting Started" />
            <Textarea label="Description (optional)" rows={2} value={pForm.description} onChange={e => setPForm({ ...pForm, description: e.target.value })} />
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setShowPlaylist(false)}>Cancel</Button>
              <Button onClick={addPlaylist}>Create</Button>
            </div>
          </div>
        </Modal>
      )}

      {showVideo && (
        <Modal title="Add Video" onClose={() => setShowVideo(false)}>
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-300">Playlist</span>
              <select value={vForm.playlist_id} onChange={e => setVForm({ ...vForm, playlist_id: e.target.value })} className="w-full rounded-lg border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500">
                {playlists.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </label>
            <Input label="Video Title" value={vForm.title} onChange={e => setVForm({ ...vForm, title: e.target.value })} placeholder="e.g. How to create your account" />
            <Input label="Video URL" value={vForm.video_url} onChange={e => setVForm({ ...vForm, video_url: e.target.value })} placeholder="YouTube link or direct .mp4 URL" />
            <p className="text-xs text-slate-400">YouTube links auto-convert to embedded player. Direct video files play inline.</p>
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setShowVideo(false)}>Cancel</Button>
              <Button onClick={addVideo}>Add Video</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
