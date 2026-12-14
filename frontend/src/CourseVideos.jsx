import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { getPlayback } from './api';
import { playbackPercent, readProgress, savePosition } from './progress';
import YouTubePlayer from './YouTubePlayer';
import { supabase } from './supabase';

import { youtubeId } from './youtube.js';
import { uploadPrivateVideo } from './privateVideo.js';

export default function CourseVideos({ course, canAddVideo, onVideoAdded, playerRef, studentId }) {
  const [videoId, setVideoId] = useState('');
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [playError, setPlayError] = useState('');
  const resumeAt = useRef(0);
  const player = useRef(null);
  const videoPanel = useRef(null);
  const videoHeading = useRef(null);
  const youtube = youtubeId(url);
  const request = useRef(0);
  const [startAt, setStartAt] = useState(0);

  const [progressError, setProgressError] = useState(false);
  const [confirmedProgress, setConfirmedProgress] = useState(null);
  const [savingProgress, setSavingProgress] = useState(false);
  const saved = useRef(new Map());
  const pending = useRef(new Map());
  const youtubeLinks = useRef(null);
  const lastSample = useRef(null);
  const hasVideos = course.videos.length > 0;

  useEffect(() => {
    if (!course.canPlay || !hasVideos) return;
    // Use the same course visibility policy as the rest of the video catalog.
    // Private storage videos continue to use the playback endpoint.
    const controller = new AbortController();
    youtubeLinks.current = Promise.resolve(supabase.from('videos')
      .select('id,video_url').eq('course_id', course.id).is('storage_path', null)
      .abortSignal(controller.signal))
      .then(({ data, error }) => {
        if (error) return null;
        return new Map(data
          .filter(video => video.video_url?.startsWith('https://') && youtubeId(video.video_url))
          .map(video => [video.id, video.video_url]));
      })
      .catch(() => null);

    return () => {
      controller.abort();
      youtubeLinks.current = null;
    };
  }, [course.id, course.canPlay, hasVideos]);

  const persist = useCallback((id, position, duration, version) => {
    if (!studentId || !Number.isFinite(position) || position < 0 || position >= 2147483647) return;
    const seconds = Math.floor(position);
    const percent = playbackPercent(seconds, duration);
    const previous = saved.current.get(id);
    if (previous?.seconds === seconds && previous.percent === percent) return;
    const record = { seconds, percent };
    saved.current.set(id, record);
    if (request.current === version) setSavingProgress(true);
    const operation = (pending.current.get(id) ?? Promise.resolve()).then(async () => {
      try {
        const confirmed = await savePosition(studentId, id, seconds, percent);
        if (request.current === version && saved.current.get(id) === record) {
          setConfirmedProgress(confirmed);
          setSavingProgress(false);
          setProgressError(false);
        }
      } catch {
        if (saved.current.get(id) !== record) return;
        saved.current.delete(id);
        if (request.current === version) {
          setSavingProgress(false);
          setProgressError(true);
        }
      }
    });
    pending.current.set(id, operation);
    void operation.then(() => {
      if (pending.current.get(id) === operation) pending.current.delete(id);
    });
  }, [studentId]);

  const flush = useCallback(() => {
    const sample = lastSample.current;
    if (sample) persist(sample.id, sample.position, sample.duration, sample.version);
  }, [persist]);

  useEffect(() => () => {
    flush();
    request.current++;
  }, [flush]);

  async function resolvePlaybackUrl(id) {
    const links = await youtubeLinks.current;
    return links?.get(id) ?? (await getPlayback(course.id, id)).url;
  }

  async function loadProgress(id) {
    if (!studentId) return {};
    try {
      await pending.current.get(id);
      return { progress: await readProgress(studentId, id) };
    } catch {
      return { progressUnavailable: true };
    }
  }

  async function play(id, position) {
    flush();
    lastSample.current = null;
    const version = ++request.current;
    setVideoId(id);
    setConfirmedProgress(null);
    setSavingProgress(false);
    setUrl('');
    setPlayError('');
    setLoading(true);
    try {
      const [url, { progress, progressUnavailable }] = await Promise.all([
        resolvePlaybackUrl(id),
        loadProgress(id)
      ]);
      if (version !== request.current) return;
      const start = position ?? progress?.watched_seconds ?? 0;
      setConfirmedProgress(progress ?? null);
      setProgressError(Boolean(progressUnavailable));
      resumeAt.current = Number.isFinite(start) ? Math.max(0, Math.floor(start)) : 0;
      setStartAt(resumeAt.current);
      setUrl(url);
    } catch (error) {
      if (version === request.current) setPlayError(error.message);
    } finally {
      if (version === request.current) setLoading(false);
    }
  }

  const activeVideoTitle = course.videos.find(video => video.id === videoId)?.title;
  const playbackVersion = request.current;
  useImperativeHandle(playerRef, () => ({
    playAt(id, position) {
      const playback = play(id, position);
      videoHeading.current?.focus({ preventScroll: true });
      videoPanel.current?.scrollIntoView({ block: 'start' });
      return playback;
    }
  }));

  return (
    <section className="panel" ref={videoPanel}>
      <h3 ref={videoHeading} tabIndex={-1}>課程影片</h3>
      {!course.canPlay && <p>此課程影片僅開放給有觀看權限的帳號。</p>}
      {course.canPlay && !course.videos.length && <p>此課程目前沒有影片。</p>}
      {course.videos.length > 0 && (
        <div className="inline-form">
          <label htmlFor="course-video">選擇影片</label>
          <select id="course-video" value={videoId}
            onChange={event => play(event.target.value)}>
            <option value="" disabled>請選擇</option>
            {course.videos.map(video => <option key={video.id} value={video.id}>{video.title}</option>)}
          </select>
          {videoId && (
            <button className="secondary" disabled={loading} onClick={() => play(videoId, player.current?.currentTime ?? lastSample.current?.position ?? resumeAt.current)}>
              重新載入影片
            </button>
          )}
        </div>
      )}
      {activeVideoTitle && <p>目前影片 · {activeVideoTitle}</p>}
      {loading && <p role="status">正在載入影片…</p>}
      {studentId && progressError && <p role="status">目前無法同步觀看進度，仍可繼續播放。</p>}
      {studentId && (savingProgress || confirmedProgress) && (
        <p role="status">
          {savingProgress ? '正在儲存觀看進度…' : <>
            續播位置 {Math.floor(confirmedProgress.watched_seconds / 60)}:{String(confirmedProgress.watched_seconds % 60).padStart(2, '0')}
            {confirmedProgress.progress_percent != null && ` · 觀看進度 ${confirmedProgress.progress_percent}%`}
          </>}
        </p>
      )}
      {playError && <p role="alert">{playError}</p>}
      {youtube && <>
        <YouTubePlayer
          key={playbackVersion}
          id={youtube}
          title={activeVideoTitle || 'YouTube 影片'}
          startAt={startAt}
          onPosition={studentId ? (position, duration) => {
            if (Number.isFinite(position) && request.current === playbackVersion) {
              lastSample.current = { id: videoId, position, duration, version: playbackVersion };
              persist(videoId, position, duration, playbackVersion);
            }
          } : undefined}
          onUnavailable={() => {
            if (request.current === playbackVersion) setProgressError(true);
          }}
        />
        <a href={`https://www.youtube.com/watch?v=${youtube}&t=${startAt}s`} target="_blank" rel="noreferrer">在 YouTube 開啟</a>
      </>}
      {url && !youtube && (
        <video
          ref={player}
          controls
          playsInline
          preload="metadata"
          style={{ display: 'block', width: '100%', marginTop: '1rem' }}
          src={url}
          onTimeUpdate={event => {
            if (!studentId || event.currentTarget.paused) return;
            const position = event.currentTarget.currentTime;
            lastSample.current = { id: videoId, position, duration: event.currentTarget.duration, version: playbackVersion };
            if (Math.abs(position - (saved.current.get(videoId)?.seconds ?? startAt)) >= 10) flush();
          }}
          onPause={event => {
            if (lastSample.current?.id === videoId) {
              persist(videoId, event.currentTarget.currentTime, event.currentTarget.duration, playbackVersion);
            }
          }}
          onSeeked={event => {
            const video = event.currentTarget;
            if (video.paused && lastSample.current?.id === videoId) {
              persist(videoId, video.currentTime, video.duration, playbackVersion);
            }
          }}
          onEnded={event => persist(videoId, event.currentTarget.currentTime, event.currentTarget.duration, playbackVersion)}
          onLoadedMetadata={event => {
            const video = event.currentTarget;
            if (resumeAt.current > 0 && resumeAt.current < video.duration) {
              video.currentTime = resumeAt.current;
            }
          }}
          onError={() => setPlayError('影片載入失敗，請重新載入影片。')}
        />
      )}
      {canAddVideo && <>
        <VideoLinkForm course={course} onVideoAdded={onVideoAdded} />
        <PrivateVideoForm course={course} onVideoAdded={onVideoAdded} />
      </>}
    </section>
  );
}

function VideoLinkForm({ course, onVideoAdded }) {
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const title = fields.get('title').trim();
    const youtube = youtubeId(fields.get('url').trim());

    setStatus('');
    setError('');
    if (!title || !youtube) {
      setError('請輸入影片名稱及有效的 YouTube 影片網址。');
      return;
    }

    setSaving(true);
    try {
      const id = crypto.randomUUID();
      const result = await supabase.from('videos').insert({
        id,
        title,
        course_id: course.id,
        video_url: `https://www.youtube.com/watch?v=${youtube}`
      });
      if (result.error) throw new Error('影片連結儲存失敗，請確認課程權限及網路連線。');
      form.reset();
      onVideoAdded({ id, title });
      setStatus('影片連結已新增。');
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save}>
      <h3>新增 YouTube 課程影片</h3>
      <fieldset className="video-upload" disabled={saving}>
        <label htmlFor="video-title">影片名稱</label>
        <input id="video-title" name="title" required />
        <label htmlFor="video-url">YouTube 影片網址</label>
        <input id="video-url" name="url" type="url" placeholder="https://youtu.be/…" required />
        <button type="submit">{saving ? '儲存中…' : '新增影片'}</button>
      </fieldset>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function PrivateVideoForm({ course, onVideoAdded }) {
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const busy = useRef(false);

  async function save(event) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    busy.current = true;
    setSaving(true);
    setStatus('');
    setError('');
    try {
      const video = await uploadPrivateVideo(supabase, course, fields.get('title'), fields.get('file'));
      form.reset();
      onVideoAdded(video);
      setStatus('私密影片已新增，可從課程影片清單播放。');
    } catch (err) {
      setError(err.message || '影片上傳失敗，請稍後再試。');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save}>
      <h3>上傳私密 MP4 課程影片</h3>
      <p>限 MP4、50 MB 以內。只有有課程觀看權限的帳號才能取得播放連結。</p>
      <fieldset className="video-upload" disabled={saving}>
        <label htmlFor="private-video-title">影片名稱</label>
        <input id="private-video-title" name="title" maxLength={200} required />
        <label htmlFor="private-video-file">MP4 影片檔案</label>
        <input id="private-video-file" name="file" type="file" accept=".mp4,video/mp4" required />
        <button type="submit">{saving ? '影片上傳中…' : '上傳私密影片'}</button>
      </fieldset>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
