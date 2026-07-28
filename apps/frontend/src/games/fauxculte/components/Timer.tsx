import { useEffect, useRef } from "react";

interface TimerProps {
  seconds: number;
  total?: number;
}

export default function Timer({ seconds, total = 30 }: TimerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wasUrgent = useRef(false);

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const progress = seconds / total;
  const dashoffset = circumference * (1 - progress);

  const isUrgent = seconds <= 5 && seconds > 0;
  const color = seconds > 10 ? "#2ecc71" : seconds > 5 ? "#f39c12" : "#e74c3c";

  useEffect(() => {
    if (isUrgent && !wasUrgent.current) {
      wasUrgent.current = true;
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
    }
    if (!isUrgent) {
      wasUrgent.current = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    }
  }, [isUrgent]);

  return (
    <div className={`timer-wrapper ${isUrgent ? "urgent" : ""}`}>
      <audio ref={audioRef} src="/sounds/urgency.mp3" loop />
      <svg width="130" height="130" viewBox="0 0 130 130">
        <circle
          cx="65"
          cy="65"
          r={radius}
          fill="none"
          stroke="#2c3e50"
          strokeWidth="10"
        />
        <circle
          cx="65"
          cy="65"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeDasharray={circumference}
          strokeDashoffset={dashoffset}
          strokeLinecap="round"
          transform="rotate(-90 65 65)"
          style={{ transition: "stroke-dashoffset 1s linear, stroke 0.5s" }}
        />
        <text
          x="65"
          y="72"
          textAnchor="middle"
          fill="white"
          fontSize="28"
          fontWeight="bold"
        >
          {seconds}
        </text>
      </svg>
    </div>
  );
}
