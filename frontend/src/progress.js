import { supabase } from './supabase';

export async function readProgress(studentId, videoId) {
  const { data, error } = await supabase.from('learning_progress')
    .select('watched_seconds,progress_percent').eq('student_id', studentId).eq('video_id', videoId).maybeSingle();
  if (error) throw error;
  return data;
}

export function playbackPercent(seconds, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return undefined;
  return Math.round(Math.min(100, seconds / duration * 100) * 100) / 100;
}

export async function savePosition(studentId, videoId, seconds, percent) {
  const { data, error } = await supabase.from('learning_progress').upsert({
    student_id: studentId,
    video_id: videoId,
    watched_seconds: seconds,
    ...(percent === undefined ? {} : { progress_percent: percent }),
    updated_at: new Date().toISOString()
  }, { onConflict: 'student_id,video_id' })
    .select('watched_seconds,progress_percent').single();
  if (error) throw error;
  return data;
}
