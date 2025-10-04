import React, { useEffect, useRef } from 'react';

interface RecordingVUMeterProps {
  analyserNode: AnalyserNode | null;
}

export const RecordingVUMeter: React.FC<RecordingVUMeterProps> = ({ analyserNode }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!analyserNode) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !canvas) return;

    const dataArray = new Uint8Array(analyserNode.frequencyBinCount);

    const draw = () => {
      requestAnimationFrame(draw);

      analyserNode.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / 20) - 2; // 20 barras
      let x = 0;

      for (let i = 0; i < 20; i++) {
        const value = dataArray[i];
        const percent = value / 255;
        const barHeight = percent * canvas.height;

        // Cor baseada no nível
        let color = "limegreen"; // verde
        if (percent > 0.6) color = "yellow"; // acima de 60%
        if (percent > 0.85) color = "red";   // acima de 85%

        ctx.fillStyle = color;
        ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);

        x += barWidth + 2;
      }
    };

    draw();
  }, [analyserNode]);

  return (
    <canvas
      ref={canvasRef}
      width={300}
      height={50}
      style={{ background: "black", borderRadius: "4px" }}
    />
  );
};
