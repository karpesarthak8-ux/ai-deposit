import { useEffect, useRef } from "react";

interface LiveMicVisualizerProps {
  stream: MediaStream | null;
  isRecording: boolean;
}

export function LiveMicVisualizer({ stream, isRecording }: LiveMicVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isRecording || !stream || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const audioCtx = new AudioContext();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    source.connect(analyser);

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    let animId = 0;

    const draw = () => {
      animId = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const barCount = 28;
      const gap = 3;
      const barWidth = (width - gap * (barCount - 1)) / barCount;

      for (let i = 0; i < barCount; i++) {
        const val = dataArray[i % bufferLength] / 255;
        const barH = Math.max(4, val * (height - 6));
        const x = i * (barWidth + gap);
        const y = (height - barH) / 2;

        ctx.fillStyle = val > 0.45 ? "#15803d" : "#64748b";
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(animId);
      source.disconnect();
      audioCtx.close().catch(() => {});
    };
  }, [stream, isRecording]);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={36}
      className="h-9 w-full max-w-[280px] rounded bg-slate-100"
      aria-label="Live microphone waveform"
    />
  );
}
