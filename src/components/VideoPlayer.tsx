import { useRef, useEffect, useState, useCallback } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { formatTime, formatDuration } from "../utils/time";
import { isTauriRuntime, mediaSrc } from "../runtime";
import { WATAN_LOGO_PLACEMENT } from "../constants/overlays";
import watanLogoPreview from "../assets/watan-logo.png";
import type { OverlaySettings } from "../types";

interface VideoPlayerProps {
  src: string;
  currentTime: number;
  onTimeUpdate: (time: number) => void;
  onLoadedMetadata?: (duration: number) => void;
  inPoint?: number;
  outPoint?: number;
  overlay?: OverlaySettings;
}

export default function VideoPlayer({
  src,
  currentTime,
  onTimeUpdate,
  onLoadedMetadata,
  inPoint,
  outPoint,
  overlay,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const seekingRef = useRef(false);
  const videoUrl = src ? (isTauriRuntime() ? convertFileSrc(src) : mediaSrc(src)) : "";
  const isWatanLogo = overlay?.logoPreset === "watan";
  const logoUrl =
    overlay?.logoEnabled && isWatanLogo
      ? watanLogoPreview
      : overlay?.logoEnabled && overlay.logoPath
        ? isTauriRuntime()
          ? convertFileSrc(overlay.logoPath)
          : mediaSrc(overlay.logoPath)
        : "";
  const watanLogoStyle = {
    left: `${(WATAN_LOGO_PLACEMENT.x / WATAN_LOGO_PLACEMENT.baseWidth) * 100}%`,
    top: `${(WATAN_LOGO_PLACEMENT.y / WATAN_LOGO_PLACEMENT.baseHeight) * 100}%`,
    width: `${(WATAN_LOGO_PLACEMENT.width / WATAN_LOGO_PLACEMENT.baseWidth) * 100}%`,
    height: `${(WATAN_LOGO_PLACEMENT.height / WATAN_LOGO_PLACEMENT.baseHeight) * 100}%`,
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleMetadata = () => {
      setDuration(video.duration);
      onLoadedMetadata?.(video.duration);
    };

    const handleTimeUpdate = () => {
      if (!seekingRef.current) {
        onTimeUpdate(video.currentTime);
      }
    };

    const handleProgress = () => {
      if (video.buffered.length > 0) {
        setBuffered(video.buffered.end(video.buffered.length - 1));
      }
    };

    const handleEnded = () => {
      setPlaying(false);
    };

    video.addEventListener("loadedmetadata", handleMetadata);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("progress", handleProgress);
    video.addEventListener("ended", handleEnded);

    return () => {
      video.removeEventListener("loadedmetadata", handleMetadata);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("progress", handleProgress);
      video.removeEventListener("ended", handleEnded);
    };
  }, [onTimeUpdate, onLoadedMetadata]);

  useEffect(() => {
    const video = videoRef.current;
    if (video && Math.abs(video.currentTime - currentTime) > 0.5) {
      seekingRef.current = true;
      video.currentTime = currentTime;
      seekingRef.current = false;
    }
  }, [currentTime]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (outPoint !== undefined && video.currentTime >= outPoint) {
        video.currentTime = inPoint || 0;
      }
      video.play().catch(() => {});
      setPlaying(true);
    } else {
      video.pause();
      setPlaying(false);
    }
  }, [inPoint, outPoint]);

  const handleSeek = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const time = parseFloat(e.target.value);
      const video = videoRef.current;
      if (video) {
        video.currentTime = time;
      }
      onTimeUpdate(time);
    },
    [onTimeUpdate],
  );

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="video-player">
      <div className="video-wrapper">
        <video ref={videoRef} src={videoUrl} preload="metadata" onClick={togglePlay} />
        {logoUrl && isWatanLogo && (
          <img
            className="video-logo-overlay watan"
            src={logoUrl}
            alt=""
            aria-hidden="true"
            style={watanLogoStyle}
          />
        )}
        {!src && <div className="video-placeholder">لا يوجد فيديو محمل</div>}
      </div>
      <div className="video-controls">
        <div className="video-progress-container">
          <div className="video-progress-bg" onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = (e.clientX - rect.left) / rect.width;
            const time = pct * duration;
            const video = videoRef.current;
            if (video) {
              video.currentTime = time;
            }
            onTimeUpdate(time);
          }}>
            <div className="video-buffered" style={{ width: `${duration > 0 ? (buffered / duration) * 100 : 0}%` }} />
            <div className="video-progress" style={{ width: `${progress}%` }} />
            {inPoint !== undefined && duration > 0 && (
              <div className="video-marker in-point" style={{ left: `${(inPoint / duration) * 100}%` }} />
            )}
            {outPoint !== undefined && duration > 0 && (
              <div className="video-marker out-point" style={{ left: `${(outPoint / duration) * 100}%` }} />
            )}
          </div>
          <input
            type="range"
            className="video-slider"
            min={0}
            max={duration || 0}
            step={0.001}
            value={currentTime}
            onChange={handleSeek}
          />
        </div>
        <div className="video-time-display">
          <button className="video-play-btn" onClick={togglePlay} title={playing ? "إيقاف مؤقت" : "تشغيل"}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              {playing
                ? <><rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" /></>
                : <polygon points="5,3 19,12 5,21" />
              }
            </svg>
          </button>
          <span className="video-time-current">{formatTime(currentTime)}</span>
          <span className="video-time-sep">/</span>
          <span className="video-time-total">{formatDuration(duration)}</span>
        </div>
      </div>
    </div>
  );
}
