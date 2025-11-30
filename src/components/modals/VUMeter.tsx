
import React, { useRef, useEffect, useState } from 'react';

interface VUMeterProps {
    leftAnalyser: AnalyserNode | null;
    rightAnalyser?: AnalyserNode | null; // Opcional para casos mono (mic)
    isActive: boolean;
}

export const VUMeter = ({ leftAnalyser, rightAnalyser, isActive }: VUMeterProps) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animationFrameIdRef = useRef<number | null>(null);

    // Refs para suavização e picos (L e R)
    const smoothedDbLRef = useRef(-Infinity);
    const peakDbLRef = useRef(-Infinity);
    const peakHoldTimeLRef = useRef(0);

    const smoothedDbRRef = useRef(-Infinity);
    const peakDbRRef = useRef(-Infinity);
    const peakHoldTimeRRef = useRef(0);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        
        const drawOffState = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            // Desenha linha divisória central desligada
            ctx.fillStyle = 'rgba(255,255,255,0.05)';
            ctx.fillRect(0, canvas.height / 2 - 1, canvas.width, 2);
        };

        if (!isActive || !leftAnalyser) {
            if (animationFrameIdRef.current) {
                cancelAnimationFrame(animationFrameIdRef.current);
                animationFrameIdRef.current = null;
            }
            drawOffState();
            // Reset values
            smoothedDbLRef.current = -Infinity;
            peakDbLRef.current = -Infinity;
            smoothedDbRRef.current = -Infinity;
            peakDbRRef.current = -Infinity;
            return;
        }

        // Configura analisadores
        leftAnalyser.fftSize = 256;
        const bufferLength = leftAnalyser.frequencyBinCount;
        const dataArrayL = new Float32Array(bufferLength);
        
        // Se rightAnalyser existir, usa. Se não, usa um array vazio (ou duplica a lógica se quisermos dual-mono visual)
        let dataArrayR: Float32Array | null = null;
        if (rightAnalyser) {
            rightAnalyser.fftSize = 256;
            dataArrayR = new Float32Array(bufferLength);
        }

        const draw = () => {
            animationFrameIdRef.current = requestAnimationFrame(draw);

            // --- CÁLCULO CANAL ESQUERDO (L) ---
            leftAnalyser.getFloatTimeDomainData(dataArrayL);
            let peakInstantL = 0.0;
            for (let i = 0; i < bufferLength; i++) {
                const val = Math.abs(dataArrayL[i]);
                if (val > peakInstantL) peakInstantL = val;
            }
            const currentDbL = 20 * Math.log10(peakInstantL + 1e-9);
            smoothedDbLRef.current = Math.max(currentDbL, smoothedDbLRef.current - 0.8); // Decay

            if (smoothedDbLRef.current > peakDbLRef.current) {
                peakDbLRef.current = smoothedDbLRef.current;
                peakHoldTimeLRef.current = Date.now();
            } else if (Date.now() - peakHoldTimeLRef.current > 1000) {
                peakDbLRef.current = Math.max(peakDbLRef.current - 0.2, smoothedDbLRef.current);
            }

            // --- CÁLCULO CANAL DIREITO (R) ---
            let currentDbR = -Infinity;
            if (rightAnalyser && dataArrayR) {
                rightAnalyser.getFloatTimeDomainData(dataArrayR);
                let peakInstantR = 0.0;
                for (let i = 0; i < bufferLength; i++) {
                    const val = Math.abs(dataArrayR[i]);
                    if (val > peakInstantR) peakInstantR = val;
                }
                currentDbR = 20 * Math.log10(peakInstantR + 1e-9);
            } else {
                // Modo Mono: Copia o canal L para R visualmente
                currentDbR = currentDbL;
            }

            smoothedDbRRef.current = Math.max(currentDbR, smoothedDbRRef.current - 0.8);

            if (smoothedDbRRef.current > peakDbRRef.current) {
                peakDbRRef.current = smoothedDbRRef.current;
                peakHoldTimeRRef.current = Date.now();
            } else if (Date.now() - peakHoldTimeRRef.current > 1000) {
                peakDbRRef.current = Math.max(peakDbRRef.current - 0.2, smoothedDbRRef.current);
            }

            // --- DESENHO ---
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            
            const width = canvas.width;
            const height = canvas.height;
            
            // Ajuste de altura para separar visualmente
            // Deixa 4px de espaço no meio (2px de cada lado da linha invisível)
            const gap = 2;
            const barHeight = (height - gap) / 2; 
            
            const dbRange = 60; // -60dB a 0dB
            const numSegments = 30; // Mais segmentos para visual mais fluido
            const segmentWidth = (width / numSegments) - 1;

            const drawChannel = (yOffset: number, dbValue: number, peakValue: number) => {
                 for(let i = 0; i < numSegments; i++) {
                    const barDb = (i + 1) * (dbRange / numSegments) - dbRange;
                    
                    // Fundo (inativo)
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
                    ctx.fillRect(i * (segmentWidth + 1), yOffset, segmentWidth, barHeight);

                    // Barra Ativa
                    if (barDb <= dbValue) {
                        if (i < numSegments * 0.65) ctx.fillStyle = '#00C24E'; // Verde
                        else if (i < numSegments * 0.85) ctx.fillStyle = '#F2DF0A'; // Amarelo
                        else ctx.fillStyle = '#E81416'; // Vermelho
                        ctx.fillRect(i * (segmentWidth + 1), yOffset, segmentWidth, barHeight);
                    }
                }
                
                // Indicador de Pico
                if (peakValue > -dbRange) {
                    const peakPos = Math.floor(((peakValue + dbRange) / dbRange) * numSegments);
                    if (peakPos >= 0 && peakPos < numSegments) {
                        ctx.fillStyle = '#C20095'; // Magenta
                        ctx.fillRect(peakPos * (segmentWidth + 1), yOffset, segmentWidth, barHeight);
                    }
                }
            };

            // Desenhar Canal L (Topo)
            drawChannel(0, smoothedDbLRef.current, peakDbLRef.current);
            
            // Desenhar Canal R (Fundo) - Empurrado para baixo para criar gap
            drawChannel(height - barHeight, smoothedDbRRef.current, peakDbRRef.current);
        };

        draw();

        return () => {
            if (animationFrameIdRef.current) {
                cancelAnimationFrame(animationFrameIdRef.current);
            }
        };
    }, [leftAnalyser, rightAnalyser, isActive]);

    return (
        <div className="vu-meter-container" style={{ flexDirection: 'row', alignItems: 'center', height: '100%' }}>
            <canvas ref={canvasRef} width="180" height="32" style={{ borderRadius: '2px' }}></canvas>
            <div className="vu-labels" style={{ 
                display: 'flex', 
                flexDirection: 'column', 
                justifyContent: 'space-between',
                height: '30px',
                fontSize: '10px', /* Aumentado de 9px para 10px */
                fontWeight: 'bold',
                marginLeft: '6px', 
                color: '#FFFFFF', /* Branco puro para contraste máximo */
                fontFamily: 'monospace',
                lineHeight: 1,
                textShadow: '0 1px 2px rgba(0,0,0,0.8)' /* Sombra para destacar do fundo */
            }}>
                <span>L</span>
                <span>R</span>
            </div>
        </div>
    );
};
