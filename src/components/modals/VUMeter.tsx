import React, { useRef, useEffect, useState } from 'react';

export const VUMeter = ({ analyserNode, isBroadcasting }: { analyserNode: AnalyserNode | null, isBroadcasting: boolean }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [dbValue, setDbValue] = useState(-Infinity);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!analyserNode || !canvas || !isBroadcasting) {
            if (canvas) {
                 const ctx = canvas.getContext('2d');
                 if (ctx) {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    const bars = 20;
                    const barWidth = canvas.width / bars;
                    ctx.fillStyle = 'var(--bg-tertiary)';
                    for(let i=0; i < bars; i++) {
                        ctx.fillRect(i * barWidth, 0, barWidth - 2, canvas.height);
                    }
                 }
            }
            setDbValue(-Infinity);
            return;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        analyserNode.fftSize = 256;
        const bufferLength = analyserNode.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        let animationFrameId: number;

        const draw = () => {
            animationFrameId = requestAnimationFrame(draw);
            analyserNode.getByteFrequencyData(dataArray);

            let sum = 0;
            for (let i = 0; i < bufferLength; i++) {
                const value = dataArray[i] / 128.0;
                sum += value * value;
            }
            const rms = Math.sqrt(sum / bufferLength);
            const db = 20 * Math.log10(rms + 1e-9);
            setDbValue(db);

            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const bars = 20;
            const barWidth = canvas.width / bars;
            const dbRange = 60;
            const activeBars = Math.round(((db + dbRange) / dbRange) * bars);
            
            for(let i=0; i < bars; i++) {
                if(i < activeBars) {
                     if (i < bars * 0.6) ctx.fillStyle = 'var(--accent-green)';
                     else if (i < bars * 0.85) ctx.fillStyle = '#f59e0b';
                     else ctx.fillStyle = 'var(--accent-red)';
                } else {
                    ctx.fillStyle = 'var(--bg-tertiary)';
                }
                ctx.fillRect(i * barWidth, 0, barWidth - 2, canvas.height);
            }
        };

        draw();

        return () => {
            cancelAnimationFrame(animationFrameId);
        };
    }, [analyserNode, isBroadcasting]);

    const displayDb = dbValue > -60 ? dbValue.toFixed(1) : '-INF';
    const isClipping = dbValue >= 0;

    return (
        <div className="vu-meter-container">
            <canvas ref={canvasRef} width="120" height="12"></canvas>
            <span className={`vu-db-label ${isClipping ? 'clipping' : ''}`}>{displayDb} dB</span>
        </div>
    );
};
