import React, { useRef, useEffect, useState } from 'react';

export const VUMeter = ({ analyserNode, isBroadcasting }: { analyserNode: AnalyserNode | null, isBroadcasting: boolean }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [dbValue, setDbValue] = useState(-Infinity);
    // FIX: Initialize useRef with null to provide the expected initial value argument.
    const animationFrameIdRef = useRef<number | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!analyserNode || !canvas || !isBroadcasting) {
            // Cleanup and reset view when not active
            if (animationFrameIdRef.current) {
                cancelAnimationFrame(animationFrameIdRef.current);
            }
            if (canvas) {
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    const bars = 20;
                    const barWidth = canvas.width / bars;
                    ctx.fillStyle = 'var(--bg-tertiary)';
                    for (let i = 0; i < bars; i++) {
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
        const bufferLength = analyserNode.fftSize;
        const dataArray = new Uint8Array(bufferLength);
        
        // State for smoothing the dB value
        let smoothedDb = -Infinity;

        const draw = () => {
            animationFrameIdRef.current = requestAnimationFrame(draw);
            analyserNode.getByteTimeDomainData(dataArray);

            let peak = 0.0;
            for (let i = 0; i < bufferLength; i++) {
                const value = Math.abs(dataArray[i] - 128) / 128.0;
                if (value > peak) {
                    peak = value;
                }
            }
            
            const currentDb = 20 * Math.log10(peak + 1e-9);

            // Apply smoothing to the dB value for a less jerky display
            if (smoothedDb === -Infinity) {
                smoothedDb = currentDb;
            } else {
                smoothedDb = smoothedDb * 0.9 + currentDb * 0.1;
            }
            
            // Only update React state if the visible value changes, to reduce re-renders
            if (Math.abs(smoothedDb - dbValue) > 0.1 || (smoothedDb === -Infinity && dbValue !== -Infinity)) {
                 setDbValue(smoothedDb);
            }

            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const bars = 20;
            const barWidth = canvas.width / bars;
            const dbRange = 60; // Map -60dB to 0dB
            const activeBars = Math.round(((smoothedDb + dbRange) / dbRange) * bars);
            
            for(let i = 0; i < bars; i++) {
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
            if (animationFrameIdRef.current) {
                cancelAnimationFrame(animationFrameIdRef.current);
            }
        };
    }, [analyserNode, isBroadcasting, dbValue]); // dbValue is included to manage state updates

    const displayDb = dbValue > -60 ? dbValue.toFixed(1) : '-INF';
    const isClipping = dbValue >= -0.1;

    return (
        <div className="vu-meter-container">
            <canvas ref={canvasRef} width="120" height="12"></canvas>
            <span className={`vu-db-label ${isClipping ? 'clipping' : ''}`}>{displayDb} dB</span>
        </div>
    );
};