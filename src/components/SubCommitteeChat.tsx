'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Paperclip, Send, ShieldAlert, Trash2, FileText } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface ChatMessage {
  id: string;
  sub_committee_id: string;
  sender_id: string;
  body: string;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  is_deleted: boolean;
  created_at: string;
  sender: { full_name?: string; role_type?: string } | { full_name?: string; role_type?: string }[] | null;
}

export function SubCommitteeChat({
  subCommitteeId,
  subCommitteeName,
  currentProfileId,
  isSuperAdmin,
}: {
  subCommitteeId: string;
  subCommitteeName: string;
  currentProfileId: string;
  isSuperAdmin: boolean;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [accessLost, setAccessLost] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadMessages = useCallback(async () => {
    try {
      const res = await fetch(`/api/sub-committees/${subCommitteeId}/messages`, {
        cache: 'no-store',
      });
      if (res.status === 403 || res.status === 401) {
        setAccessLost(true);
        setMessages([]);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setMessages(data.messages ?? []);
      setAccessLost(false);
    } catch {
      // ignore transient network errors
    }
  }, [subCommitteeId]);

  useEffect(() => {
    let active = true;

    const timer = setTimeout(() => {
      if (active) void loadMessages();
    }, 0);

    let supabase: ReturnType<typeof createClient> | null = null;
    try {
      supabase = createClient();
    } catch {
      supabase = null;
    }

    const channel = supabase
      ?.channel(`sc-chat-${subCommitteeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sub_committee_messages',
          filter: `sub_committee_id=eq.${subCommitteeId}`,
        },
        () => {
          void loadMessages();
        }
      )
      .subscribe();

    const interval = setInterval(() => {
      void loadMessages();
    }, 8000);

    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(interval);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [subCommitteeId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (accessLost || sending) return;
    if (!body.trim() && !file) return;

    setSending(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('body', body.trim());
      if (file) fd.append('file', file);

      const res = await fetch(`/api/sub-committees/${subCommitteeId}/messages`, {
        method: 'POST',
        body: fd,
      });

      if (res.status === 403 || res.status === 401) {
        setAccessLost(true);
        setMessages([]);
        setError('Your access to this sub-committee has been removed.');
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not send message.');
        return;
      }

      setBody('');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadMessages();
    } catch {
      setError('Network error while sending message.');
    } finally {
      setSending(false);
    }
  }

  async function handleModerateDelete(messageId: string) {
    const res = await fetch(
      `/api/sub-committees/${subCommitteeId}/messages?messageId=${encodeURIComponent(messageId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      await loadMessages();
    }
  }

  if (accessLost) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
        Access revoked: you are no longer assigned to <strong>{subCommitteeName}</strong>.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <h3 className="text-sm font-bold text-slate-900">
          {subCommitteeName} — Real-Time Chat
        </h3>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
          <ShieldAlert className="h-3.5 w-3.5" />
          Notice: Super Admin can view and moderate all sub-committee chats.
        </span>
      </div>

      <div className="max-h-72 overflow-y-auto space-y-2 rounded-xl border border-slate-200 bg-white p-3">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            No messages yet. Start the conversation below.
          </p>
        ) : (
          messages.map((m) => {
            const senderObj = Array.isArray(m.sender) ? m.sender[0] : m.sender;
            const isOwn = m.sender_id === currentProfileId;
            const fileUrl = m.attachment_path
              ? `/api/sub-committees/${subCommitteeId}/file?path=${encodeURIComponent(
                  m.attachment_path
                )}&name=${encodeURIComponent(m.attachment_name ?? 'attachment')}`
              : null;
            const isImage = Boolean(m.attachment_type?.startsWith('image/'));

            return (
              <div
                key={m.id}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                    m.is_deleted
                      ? 'bg-slate-100 text-slate-500 italic border border-slate-200'
                      : isOwn
                      ? 'bg-[var(--brand-green)] text-white'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-0.5">
                    <span className="font-bold text-[11px] opacity-90">
                      {senderObj?.full_name ?? 'Member'}
                      {senderObj?.role_type === 'super_admin' ? ' (Super Admin)' : ''}
                    </span>
                    {isSuperAdmin && !m.is_deleted && (
                      <button
                        type="button"
                        onClick={() => void handleModerateDelete(m.id)}
                        className="opacity-75 hover:opacity-100"
                        title="Remove message (Super Admin moderation)"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}

                  {fileUrl && !m.is_deleted && (
                    <div className="mt-1.5">
                      {isImage ? (
                        <a href={fileUrl} target="_blank" rel="noreferrer" className="block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={fileUrl}
                            alt={m.attachment_name ?? 'Attachment'}
                            className="max-h-40 rounded-lg border border-black/10 object-contain bg-white"
                          />
                        </a>
                      ) : (
                        <a
                          href={fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1 underline font-semibold ${
                            isOwn ? 'text-white' : 'text-[var(--brand-green)]'
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {m.attachment_name ?? 'Download attachment'}
                        </a>
                      )}
                    </div>
                  )}

                  <p className="mt-1 text-[10px] opacity-70">
                    {new Date(m.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

      <form onSubmit={handleSend} className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 min-w-[180px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
          <Paperclip className="h-3.5 w-3.5" />
          <span className="max-w-[110px] truncate">{file ? file.name : 'Attach'}</span>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <button
          type="submit"
          disabled={sending || (!body.trim() && !file)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {sending ? 'Sending...' : 'Send'}
        </button>
      </form>
    </div>
  );
}
