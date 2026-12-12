import React, { useEffect, useRef } from 'react';

let apiReady;

function loadPlayerApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiReady) {
    apiReady = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try {
          previous?.();
        } finally {
          resolve(window.YT);
        }
      };
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => {
        window.onYouTubeIframeAPIReady = previous;
        script.remove();
        reject(new Error('YouTube player API unavailable'));
      };
      document.head.append(script);
    }).catch(error => {
      apiReady = undefined;
      throw error;
    });
  }
  return apiReady;
}

export default function YouTubePlayer({ id, title, startAt, onPosition, onUnavailable }) {
  const container = useRef(null);
  const callbacks = useRef({ onPosition, onUnavailable });
  useEffect(() => {
    callbacks.current = { onPosition, onUnavailable };
  }, [onPosition, onUnavailable]);

  const tracksProgress = Boolean(onPosition);

  useEffect(() => {
    const host = container.current;
    const frame = document.createElement('iframe');
    const params = new URLSearchParams({ start: String(startAt), playsinline: '1' });
    if (tracksProgress) {
      params.set('enablejsapi', '1');
      params.set('origin', window.location.origin);
    }
    frame.src = `https://www.youtube-nocookie.com/embed/${id}?${params}`;
    frame.title = title;
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    Object.assign(frame.style, { width: '100%', aspectRatio: '16 / 9', border: '0' });
    host.append(frame);

    let active = true;
    let player;
    let started = false;
    let pauseSampleTimer;
    const sample = () => {
      if (started) callbacks.current.onPosition?.(player?.getCurrentTime?.(), player?.getDuration?.());
    };
    const timer = tracksProgress ? window.setInterval(sample, 10000) : null;
    if (tracksProgress) {
      loadPlayerApi().then(YT => {
        if (!active) return;
        player = new YT.Player(frame, {
          events: {
            onStateChange(event) {
              if (!active) return;
              window.clearTimeout(pauseSampleTimer);
              if (event.data === YT.PlayerState.PLAYING) started = true;
              if (event.data === YT.PlayerState.ENDED) sample();
              if (event.data === YT.PlayerState.PAUSED) {
                sample();
                // The iframe can report the previous position while a seek is settling.
                pauseSampleTimer = window.setTimeout(() => {
                  if (active && player?.getPlayerState?.() === YT.PlayerState.PAUSED) sample();
                }, 750);
              }
            },
            onError() {
              if (active) callbacks.current.onUnavailable?.();
            }
          }
        });
      }).catch(() => {
        if (active) callbacks.current.onUnavailable?.();
      });
    }
    return () => {
      active = false;
      if (timer !== null) window.clearInterval(timer);
      window.clearTimeout(pauseSampleTimer);
      sample();
      player?.destroy();
      frame.remove();
    };
  }, [id, title, startAt, tracksProgress]);

  return <div ref={container} />;
}
