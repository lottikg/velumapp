import { useEffect, useState, type RefObject } from "react";

export interface VideoState {
  paused: boolean;
  waiting: boolean;
  time: number;
  duration: number;
  buffered: number;
}

const IDLE: VideoState = { paused: true, waiting: true, time: 0, duration: 0, buffered: 0 };

const EVENTS = [
  "play",
  "pause",
  "playing",
  "waiting",
  "seeking",
  "seeked",
  "timeupdate",
  "durationchange",
  "progress",
  "emptied",
];

/** Reactive view of the video element. `source` changes when it is replaced. */
export function useVideoState(videoRef: RefObject<HTMLVideoElement | null>, source: unknown) {
  const [state, setState] = useState(IDLE);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return setState(IDLE);
    const read = () => {
      const { buffered, currentTime } = video;
      let end = 0;
      for (let i = 0; i < buffered.length; i++) {
        if (buffered.start(i) <= currentTime + 1) end = Math.max(end, buffered.end(i));
      }
      setState({
        paused: video.paused,
        waiting: video.seeking || video.readyState < 3,
        time: currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        buffered: end,
      });
    };
    read();
    EVENTS.forEach((name) => video.addEventListener(name, read));
    return () => EVENTS.forEach((name) => video.removeEventListener(name, read));
  }, [videoRef, source]);

  return state;
}
