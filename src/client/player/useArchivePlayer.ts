import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ClipSummary,
  PlaybackRequest,
} from "../../shared/contracts";
import { resolveEpochToClip } from "../../shared/playback";

type PlayerError = {
  title: string;
  message: string;
  action: "play" | "retry" | "none";
} | null;

interface PendingLoad {
  token: number;
  slot: 0 | 1;
  clip: ClipSummary;
  seekSeconds: number;
  autoplay: boolean;
}

interface UseArchivePlayerOptions {
  clips: readonly ClipSummary[];
  request: PlaybackRequest | null;
  onPositionChange: (epoch: number | null) => void;
  onArchiveEnded: () => void;
}

function clampSeekSeconds(seconds: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(seconds, Math.max(0, duration - 0.1)));
}

function mediaErrorMessage(error: MediaError | null): PlayerError {
  switch (error?.code) {
    case MediaError.MEDIA_ERR_ABORTED:
      return {
        title: "播放已中断",
        message: "视频读取被中断，请重试。",
        action: "retry",
      };
    case MediaError.MEDIA_ERR_NETWORK:
      return {
        title: "无法读取录像",
        message: "请检查 NAS 连接和本地录像服务是否正常。",
        action: "retry",
      };
    case MediaError.MEDIA_ERR_DECODE:
      return {
        title: "无法解码录像",
        message: "浏览器可能不支持该视频的编码格式。",
        action: "retry",
      };
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      return {
        title: "浏览器不支持此视频",
        message: "如果录像使用 HEVC/H.265，当前浏览器可能无法直接播放。",
        action: "retry",
      };
    default:
      return {
        title: "播放失败",
        message: "无法播放这个录像片段。",
        action: "retry",
      };
  }
}

export function useArchivePlayer({
  clips,
  request,
  onPositionChange,
  onArchiveEnded,
}: UseArchivePlayerOptions) {
  const slotARef = useRef<HTMLVideoElement>(null);
  const slotBRef = useRef<HTMLVideoElement>(null);
  const videoRefs = useMemo(() => [slotARef, slotBRef] as const, []);
  const activeSlotRef = useRef<0 | 1>(0);
  const currentClipIdRef = useRef<string | null>(null);
  const pendingLoadRef = useRef<PendingLoad | null>(null);
  const decodeCheckTimerRef = useRef<number | null>(null);
  const loadTokenRef = useRef(0);
  const clipsRef = useRef(clips);
  const onPositionChangeRef = useRef(onPositionChange);
  const onArchiveEndedRef = useRef(onArchiveEnded);

  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const [currentClipId, setCurrentClipId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [globalEpoch, setGlobalEpoch] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [volume, setVolumeState] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [error, setError] = useState<PlayerError>(null);

  useEffect(() => {
    clipsRef.current = clips;
  }, [clips]);

  useEffect(
    () => () => {
      if (decodeCheckTimerRef.current !== null) {
        window.clearTimeout(decodeCheckTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    onPositionChangeRef.current = onPositionChange;
  }, [onPositionChange]);

  useEffect(() => {
    onArchiveEndedRef.current = onArchiveEnded;
  }, [onArchiveEnded]);

  const currentClip =
    clips.find((clip) => clip.id === currentClipId) ?? null;
  const currentIndex = currentClip
    ? clips.findIndex((clip) => clip.id === currentClip.id)
    : -1;

  const getVideo = useCallback(
    (slot: 0 | 1) => videoRefs[slot].current,
    [videoRefs],
  );

  const applyVideoSettings = useCallback(() => {
    for (const ref of videoRefs) {
      const video = ref.current;
      if (!video) {
        continue;
      }
      video.volume = volume;
      video.muted = isMuted;
      video.playbackRate = playbackRate;
    }
  }, [isMuted, playbackRate, videoRefs, volume]);

  useEffect(() => {
    applyVideoSettings();
  }, [applyVideoSettings]);

  const reportPosition = useCallback((clip: ClipSummary, seconds: number) => {
    const epoch = Math.round(clip.startEpoch + seconds);
    setCurrentTime(seconds);
    setGlobalEpoch(epoch);
    onPositionChangeRef.current(epoch);
  }, []);

  const activateReadySlot = useCallback(
    async (
      slot: 0 | 1,
      clip: ClipSummary,
      seekSeconds: number,
      autoplay: boolean,
    ) => {
      const video = getVideo(slot);
      const otherVideo = getVideo(slot === 0 ? 1 : 0);
      if (!video) {
        return;
      }

      const safeSeek = clampSeekSeconds(seekSeconds, video.duration);
      video.currentTime = safeSeek;
      otherVideo?.pause();
      setActiveSlot(slot);
      activeSlotRef.current = slot;
      setCurrentClipId(clip.id);
      currentClipIdRef.current = clip.id;
      setDuration(Number.isFinite(video.duration) ? video.duration : 60);
      setIsBuffering(false);
      setError(null);
      reportPosition(clip, safeSeek);

      if (autoplay) {
        try {
          await video.play();
          setIsPlaying(true);
        } catch {
          setIsPlaying(false);
          setError({
            title: "播放被浏览器暂停",
            message: "点击播放按钮即可从当前位置继续。",
            action: "play",
          });
        }
      } else {
        video.pause();
        setIsPlaying(false);
      }
    },
    [getVideo, reportPosition],
  );

  const loadClip = useCallback(
    (
      clip: ClipSummary,
      seekEpoch: number,
      autoplay: boolean,
      preferredSlot?: 0 | 1,
    ) => {
      const currentActive = activeSlotRef.current;
      const inactiveSlot: 0 | 1 = currentActive === 0 ? 1 : 0;
      const slot = preferredSlot ?? inactiveSlot;
      const video = getVideo(slot);
      if (!video) {
        return;
      }

      const token = ++loadTokenRef.current;
      if (decodeCheckTimerRef.current !== null) {
        window.clearTimeout(decodeCheckTimerRef.current);
        decodeCheckTimerRef.current = null;
      }
      const seekSeconds = Math.max(0, seekEpoch - clip.startEpoch);
      const targetSlotIsLoaded =
        video.dataset.clipId === clip.id && video.readyState >= 2;

      pendingLoadRef.current = {
        token,
        slot,
        clip,
        seekSeconds,
        autoplay,
      };
      setIsBuffering(true);
      setError(null);

      if (targetSlotIsLoaded) {
        void activateReadySlot(slot, clip, seekSeconds, autoplay);
        pendingLoadRef.current = null;
        return;
      }

      if (video.dataset.clipId !== clip.id || video.error) {
        video.pause();
        video.dataset.clipId = clip.id;
        video.src = clip.streamUrl;
        video.load();
      } else {
        const safeSeek = clampSeekSeconds(seekSeconds, video.duration || 60);
        video.currentTime = safeSeek;
        if (video.readyState >= 3) {
          void activateReadySlot(slot, clip, seekSeconds, autoplay);
          pendingLoadRef.current = null;
        }
      }
    },
    [activateReadySlot, getVideo],
  );

  const seekToEpoch = useCallback(
    (epoch: number, autoplay = true): boolean => {
      const availableClips = clipsRef.current;
      const resolution = resolveEpochToClip(availableClips, epoch);
      if (!resolution) {
        return false;
      }

      if (resolution.clip.id === currentClipIdRef.current) {
        const video = getVideo(activeSlotRef.current);
        if (video) {
          const seconds = resolution.seekEpoch - resolution.clip.startEpoch;
          video.currentTime = clampSeekSeconds(seconds, video.duration || 60);
          reportPosition(resolution.clip, video.currentTime);
          if (autoplay && video.paused) {
            void video.play().then(
              () => setIsPlaying(true),
              () => setIsPlaying(false),
            );
          }
          return true;
        }
      }

      loadClip(resolution.clip, resolution.seekEpoch, autoplay);
      return true;
    },
    [getVideo, loadClip, reportPosition],
  );

  useEffect(() => {
    if (!request) {
      return;
    }
    seekToEpoch(request.epoch, request.autoplay);
  }, [request, seekToEpoch]);

  useEffect(() => {
    const activeClip = clips.find((clip) => clip.id === currentClipId);
    if (!activeClip) {
      return;
    }

    const nextClip = clips[currentIndex + 1];
    if (!nextClip) {
      return;
    }

    const inactiveSlot: 0 | 1 = activeSlot === 0 ? 1 : 0;
    const video = getVideo(inactiveSlot);
    const pending = pendingLoadRef.current;
    if (
      !video ||
      (pending && pending.slot === inactiveSlot) ||
      video.dataset.clipId === nextClip.id
    ) {
      return;
    }

    video.pause();
    video.dataset.clipId = nextClip.id;
    video.src = nextClip.streamUrl;
    video.load();
  }, [
    activeSlot,
    clips,
    currentClipId,
    currentIndex,
    getVideo,
  ]);

  const handleLoadedMetadata = useCallback(
    (slot: 0 | 1) => {
      const video = getVideo(slot);
      const pending = pendingLoadRef.current;
      if (!video || !pending || pending.slot !== slot) {
        return;
      }
      const safeSeek = clampSeekSeconds(pending.seekSeconds, video.duration);
      video.currentTime = safeSeek;
      setDuration(Number.isFinite(video.duration) ? video.duration : 60);
    },
    [getVideo],
  );

  const handleCanPlay = useCallback(
    (slot: 0 | 1) => {
      const pending = pendingLoadRef.current;
      if (!pending || pending.slot !== slot) {
        return;
      }
      const video = getVideo(slot);
      if (video && (video.videoWidth === 0 || video.videoHeight === 0)) {
        if (decodeCheckTimerRef.current !== null) {
          window.clearTimeout(decodeCheckTimerRef.current);
        }
        decodeCheckTimerRef.current = window.setTimeout(() => {
          decodeCheckTimerRef.current = null;
          const currentPending = pendingLoadRef.current;
          const currentVideo = getVideo(slot);
          if (
            !currentPending ||
            currentPending.slot !== slot ||
            !currentVideo
          ) {
            return;
          }
          if (currentVideo.videoWidth > 0 && currentVideo.videoHeight > 0) {
            pendingLoadRef.current = null;
            void activateReadySlot(
              slot,
              currentPending.clip,
              currentPending.seekSeconds,
              currentPending.autoplay,
            );
            return;
          }
          pendingLoadRef.current = null;
          setIsBuffering(false);
          setIsPlaying(false);
          setError({
            title: "当前浏览器无法解码 HEVC",
            message:
              "录像使用 HEVC/H.265 编码。请开启 Chrome 硬件加速，确认 Windows 已安装可用的 HEVC 视频扩展，然后完全退出并重新打开 Chrome。",
            action: "none",
          });
        }, 1200);
        return;
      }
      pendingLoadRef.current = null;
      void activateReadySlot(
        slot,
        pending.clip,
        pending.seekSeconds,
        pending.autoplay,
      );
    },
    [activateReadySlot, getVideo],
  );

  const handleTimeUpdate = useCallback(
    (slot: 0 | 1) => {
      if (slot !== activeSlotRef.current) {
        return;
      }
      const video = getVideo(slot);
      const clip = clipsRef.current.find(
        (candidate) => candidate.id === currentClipIdRef.current,
      );
      if (!video || !clip) {
        return;
      }
      reportPosition(clip, video.currentTime);
    },
    [getVideo, reportPosition],
  );

  const handleEnded = useCallback(
    (slot: 0 | 1) => {
      if (slot !== activeSlotRef.current) {
        return;
      }

      const current = clipsRef.current.find(
        (clip) => clip.id === currentClipIdRef.current,
      );
      if (!current) {
        return;
      }
      const index = clipsRef.current.findIndex(
        (clip) => clip.id === current.id,
      );
      const next = clipsRef.current[index + 1];
      if (!next) {
        setIsPlaying(false);
        onArchiveEndedRef.current();
        return;
      }

      const inactiveSlot: 0 | 1 = slot === 0 ? 1 : 0;
      const preloaded = getVideo(inactiveSlot);
      if (preloaded?.dataset.clipId === next.id && preloaded.readyState >= 2) {
        void activateReadySlot(inactiveSlot, next, 0, true);
      } else {
        loadClip(next, next.startEpoch, true);
      }
    },
    [activateReadySlot, getVideo, loadClip],
  );

  const handlePlay = useCallback(
    (slot: 0 | 1) => {
      if (slot === activeSlotRef.current) {
        setIsPlaying(true);
      }
    },
    [],
  );

  const handlePause = useCallback(
    (slot: 0 | 1) => {
      if (slot === activeSlotRef.current) {
        setIsPlaying(false);
      }
    },
    [],
  );

  const handleMediaError = useCallback(
    (slot: 0 | 1) => {
      const video = getVideo(slot);
      if (!video) {
        return;
      }
      if (
        slot === activeSlotRef.current ||
        pendingLoadRef.current?.slot === slot
      ) {
        pendingLoadRef.current = null;
        setIsBuffering(false);
        setIsPlaying(false);
        setError(mediaErrorMessage(video.error));
      }
    },
    [getVideo],
  );

  const play = useCallback(async () => {
    const video = getVideo(activeSlotRef.current);
    if (!video) {
      return;
    }
    if (
      Number.isFinite(video.duration) &&
      video.currentTime >= video.duration - 0.2
    ) {
      video.currentTime = 0;
    }
    try {
      await video.play();
      setError(null);
    } catch {
      setError({
        title: "无法开始播放",
        message: "请再次点击播放，或重新选择录像片段。",
          action: "play",
      });
    }
  }, [getVideo]);

  const pause = useCallback(() => {
    getVideo(activeSlotRef.current)?.pause();
  }, [getVideo]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      void play();
    }
  }, [isPlaying, pause, play]);

  const seekWithinClip = useCallback(
    (seconds: number) => {
      const video = getVideo(activeSlotRef.current);
      const clip = clipsRef.current.find(
        (candidate) => candidate.id === currentClipIdRef.current,
      );
      if (!video || !clip) {
        return;
      }
      const safeSeconds = clampSeekSeconds(seconds, video.duration || 60);
      video.currentTime = safeSeconds;
      reportPosition(clip, safeSeconds);
    },
    [getVideo, reportPosition],
  );

  const playAdjacentClip = useCallback(
    (direction: -1 | 1) => {
      const available = clipsRef.current;
      const index = available.findIndex(
        (clip) => clip.id === currentClipIdRef.current,
      );
      const target = available[index + direction];
      if (target) {
        loadClip(target, target.startEpoch, true);
      }
    },
    [loadClip],
  );

  const setVolume = useCallback((value: number) => {
    const safeValue = Math.max(0, Math.min(1, value));
    setVolumeState(safeValue);
    if (safeValue > 0) {
      setIsMuted(false);
    }
  }, []);

  const toggleMuted = useCallback(() => {
    setIsMuted((current) => !current);
  }, []);

  const changePlaybackRate = useCallback((rate: number) => {
    setPlaybackRate(rate);
  }, []);

  const retry = useCallback(() => {
    if (!currentClip) {
      return;
    }
    const video = getVideo(activeSlotRef.current);
    const seconds = video?.currentTime ?? 0;
    loadClip(
      currentClip,
      currentClip.startEpoch + seconds,
      true,
      activeSlotRef.current,
    );
  }, [currentClip, getVideo, loadClip]);

  return {
    videoRefs,
    activeSlot,
    currentClip,
    currentIndex,
    currentTime,
    duration,
    globalEpoch,
    isPlaying,
    isBuffering,
    volume,
    isMuted,
    playbackRate,
    error,
    play,
    pause,
    togglePlay,
    seekWithinClip,
    seekToEpoch,
    playAdjacentClip,
    setVolume,
    toggleMuted,
    changePlaybackRate,
    retry,
    handleLoadedMetadata,
    handleCanPlay,
    handleTimeUpdate,
    handleEnded,
    handlePlay,
    handlePause,
    handleMediaError,
  };
}
