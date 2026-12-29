'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Users } from 'lucide-react';
import { Room, RoomEvent, Track, type RemoteParticipant } from 'livekit-client';

interface ParticipantMedia {
  sid: string;
  identity: string;
  name: string;
}

export function LiveKitMeetingRoom({
  meetingId,
  meetingTitle,
  backHref,
}: {
  meetingId: string;
  meetingTitle: string;
  backHref: string;
}) {
  const [status, setStatus] = useState<'connecting' | 'connected' | 'error' | 'left'>('connecting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [participants, setParticipants] = useState<ParticipantMedia[]>([]);
  const roomRef = useRef<Room | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;

    function syncParticipants() {
      const list: ParticipantMedia[] = Array.from(room.remoteParticipants.values()).map(
        (p: RemoteParticipant) => ({
          sid: p.sid,
          identity: p.identity,
          name: p.name || p.identity,
        })
      );
      setParticipants(list);
    }

    async function connect() {
      try {
        const res = await fetch(`/api/livekit/token?meetingId=${encodeURIComponent(meetingId)}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok) {
          if (active) {
            setStatus('error');
            setErrorMsg(data.error ?? 'Could not join meeting.');
          }
          return;
        }

        room.on(RoomEvent.ParticipantConnected, syncParticipants);
        room.on(RoomEvent.ParticipantDisconnected, syncParticipants);

        room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
          const el = track.attach();
          el.dataset.participantSid = participant.sid;
          if (track.kind === Track.Kind.Video) {
            el.className = 'w-full h-56 rounded-xl bg-slate-900 object-cover';
          }
          remoteContainerRef.current?.appendChild(el);
        });

        room.on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach().forEach((el) => el.remove());
        });

        room.on(RoomEvent.Disconnected, () => {
          if (active) setStatus('left');
        });

        await room.connect(data.wsUrl, data.token);
        if (!active) {
          await room.disconnect();
          return;
        }

        setStatus('connected');
        syncParticipants();

        try {
          await room.localParticipant.enableCameraAndMicrophone();
          const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
          if (camPub?.track && localVideoRef.current) {
            camPub.track.attach(localVideoRef.current);
          }
        } catch {
          // Camera/mic may be unavailable in headless or permission-denied environments
          setMicEnabled(false);
          setCamEnabled(false);
        }
      } catch (err) {
        if (active) {
          setStatus('error');
          setErrorMsg(err instanceof Error ? err.message : 'Failed to connect to LiveKit.');
        }
      }
    }

    void connect();

    return () => {
      active = false;
      void room.disconnect();
    };
  }, [meetingId]);

  async function toggleMic() {
    const room = roomRef.current;
    if (!room) return;
    const next = !micEnabled;
    await room.localParticipant.setMicrophoneEnabled(next);
    setMicEnabled(next);
  }

  async function toggleCam() {
    const room = roomRef.current;
    if (!room) return;
    const next = !camEnabled;
    await room.localParticipant.setCameraEnabled(next);
    const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    if (next && camPub?.track && localVideoRef.current) {
      camPub.track.attach(localVideoRef.current);
    }
    setCamEnabled(next);
  }

  async function leaveRoom() {
    await roomRef.current?.disconnect();
    setStatus('left');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{meetingTitle}</h2>
          <p className="text-xs text-slate-500">
            Status:{' '}
            <span className="font-semibold capitalize text-[var(--brand-green)]">{status}</span>
            {status === 'connected' ? ` · ${participants.length + 1} participant(s)` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status === 'connected' && (
            <>
              <button
                type="button"
                onClick={() => void toggleMic()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  micEnabled ? 'bg-slate-800 text-white' : 'bg-red-100 text-red-700'
                }`}
              >
                {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                {micEnabled ? 'Mute' : 'Unmute'}
              </button>
              <button
                type="button"
                onClick={() => void toggleCam()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  camEnabled ? 'bg-slate-800 text-white' : 'bg-red-100 text-red-700'
                }`}
              >
                {camEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
                {camEnabled ? 'Camera On' : 'Camera Off'}
              </button>
              <button
                type="button"
                onClick={() => void leaveRoom()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <PhoneOff className="h-4 w-4" />
                Leave
              </button>
            </>
          )}
          <Link
            href={backHref}
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            Back to Meetings
          </Link>
        </div>
      </div>

      {status === 'error' && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {status === 'left' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          You have left the meeting room.
        </div>
      )}

      {status === 'connected' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
            <p className="text-xs font-bold uppercase text-slate-500">Your Video</p>
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-56 rounded-xl bg-slate-900 object-cover"
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 lg:col-span-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500">
              <Users className="h-4 w-4" />
              <span>Remote Participants ({participants.length})</span>
            </div>
            <div ref={remoteContainerRef} className="grid gap-3 sm:grid-cols-2" />
            {participants.length === 0 && (
              <p className="text-xs text-slate-500 py-6 text-center">
                Waiting for other invited participants to join...
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
