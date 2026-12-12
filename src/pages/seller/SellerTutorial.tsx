import { useEffect, useState } from 'react';
import { GraduationCap, Play } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, Badge } from '@/components/ui';
import type { TutorialPlaylist, TutorialVideo } from '@/types';

function embedUrl(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  if (m) return 'https://www.youtube.com/embed/' + m[1];
  return null;
}

export default function SellerTutorial() {
  const [playlists, setPlaylists] = useState<TutorialPlaylist[]>([]);
  const [videos, setVideos] = useState<TutorialVideo[]>([]);
  const [selected, setSelected] = useState<TutorialVideo | null>(null);

  useEffect(() => {
    supabase.from('tutorial_playlists').select('*').order('sort_order').then(({ data }) => setPlaylists(data ?? []));
    supabase.from('tutorial_videos').select('*').order('sort_order').then(({ data }) => setVideos(data ?? []));
  }, []);

  const byPlaylist = (pid: string) => videos.filter(v => v.playlist_id === pid);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-1">
        {playlists.length === 0 && (
          <Card className="p-6 text-sm text-slate-400">No tutorials yet — the admin will add videos here.</Card>
        )}
        {playlists.map(p => {
          const vids = byPlaylist(p.id);
          if (vids.length === 0) return null;
          return (
            <Card key={p.id}>
              <CardHeader title={p.title} subtitle={p.description ?? undefined} />
              <div className="divide-y divide-slate-800">
                {vids.map(v => (
                  <button
                    key={v.id}
                    onClick={() => setSelected(v)}
                    className={'flex w-full items-center gap-3 px-6 py-3 text-left transition hover:bg-slate-800 ' + (selected?.id === v.id ? 'bg-emerald-500/15' : '')}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-400">
                      <Play className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-sm font-medium text-slate-200">{v.title}</span>
                  </button>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="lg:col-span-2">
        <Card className="overflow-hidden">
          {selected ? (
            <>
              {embedUrl(selected.video_url) ? (
                <div className="aspect-video w-full">
                  <iframe
                    src={embedUrl(selected.video_url)!}
                    title={selected.title}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <video src={selected.video_url} controls className="aspect-video w-full bg-black" />
              )}
              <div className="flex items-center justify-between px-6 py-4">
                <div>
                  <p className="font-semibold text-slate-100">{selected.title}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{playlists.find(p => p.id === selected.playlist_id)?.title}</p>
                </div>
                <Badge tone="blue"><GraduationCap className="mr-1 h-3 w-3" />Tutorial</Badge>
              </div>
            </>
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-3 text-slate-400">
              <GraduationCap className="h-10 w-10" />
              <p className="text-sm">Select a video from the playlist to watch</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
