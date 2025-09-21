import React, { useState, useEffect, useRef } from 'react';
// FIX: The package is now imported as per the guidelines.
import { GoogleGenAI } from "@google/genai";
import { Icon } from '../Icon';
import { CoPilotModalConfig } from '../../types';
import * as db from '../../db';

const useDraggableModal = (modalRef: React.RefObject<HTMLDivElement>) => {
    const [position, setPosition] = useState({ x: window.innerWidth / 2 - 250, y: 100 });
    const isDraggingRef = useRef(false);
    const offsetRef = useRef({ x: 0, y: 0 });

    const onMouseDown = (e: React.MouseEvent) => {
        if (!modalRef.current) return;
        isDraggingRef.current = true;
        const rect = modalRef.current.getBoundingClientRect();
        offsetRef.current = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'move';
    };

    const onMouseMove = (e: MouseEvent) => {
        if (!isDraggingRef.current) return;
        e.preventDefault();
        setPosition({
            x: e.clientX - offsetRef.current.x,
            y: e.clientY - offsetRef.current.y,
        });
    };

    const onMouseUp = () => {
        isDraggingRef.current = false;
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
    };

    useEffect(() => {
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);

        return () => {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };
    }, []);

    return { position, onMouseDown };
};


export const CoPilotModal = ({
    isOpen,
    onClose,
    config,
    geminiApiKey,
}: {
    isOpen: boolean;
    onClose: () => void;
    config: CoPilotModalConfig | null;
    geminiApiKey: string;
}) => {
    const [prompt, setPrompt] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [generatedText, setGeneratedText] = useState('');
    const [error, setError] = useState('');
    const modalRef = useRef<HTMLDivElement>(null);
    const { position, onMouseDown } = useDraggableModal(modalRef);

    useEffect(() => {
        if (isOpen && config) {
            setPrompt(config.prompt);
            setGeneratedText('');
            setError('');
            setIsLoading(false);
        }
    }, [isOpen, config]);

    const handleGenerate = async () => {
        if (!prompt.trim()) return;
        if (!geminiApiKey) {
            setError('A Chave de API do Google Gemini não foi configurada. Por favor, adicione-a em "Opções" > "Opções Gerais".');
            return;
        }

        setIsLoading(true);
        setGeneratedText('');
        setError('');

        try {
            // FIX: Use the correct class name 'GoogleGenAI' as per the guidelines.
            const ai = new GoogleGenAI({ apiKey: geminiApiKey });

            const fullPrompt = `${prompt}\n\n(Instrução: Gere um texto informativo e conciso, ideal para um locutor de rádio ler ao vivo. O texto deve ser puro, sem formatação ou notas de produção.)`;
            
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: fullPrompt,
            });
            
            const text = response.text;

            if (text) {
                const cleanText = text.replace(/\*\*/g, '').replace(/\*/g, '').trim();
                setGeneratedText(cleanText);
                // Log the successful generation
                db.addAILogEntry({
                    songName: config?.targetItemName || 'N/A',
                    prompt: prompt,
                    generatedText: cleanText,
                });
            } else {
                throw new Error("A resposta da IA estava vazia.");
            }
        } catch (err) {
            console.error("Gemini API Error:", err);
            const errorMessage = err instanceof Error ? err.message : 'Ocorreu um erro desconhecido.';
            
            // Check for specific overload error and show a user-friendly message
            if (errorMessage.includes('503') || errorMessage.toLowerCase().includes('model is overloaded')) {
                setError('O modelo de IA está sobrecarregado no momento. Por favor, tente novamente em alguns instantes.');
            } else {
                setError(`Falha ao gerar conteúdo: ${errorMessage}`);
            }
        } finally {
            setIsLoading(false);
        }
    };

    if (!isOpen || !config) return null;

    const isGenerateButtonDisabled = isLoading || !prompt.trim();
    const generateButtonText = isLoading ? 'Pesquisando...' : 'Pesquisar';

    return (
        <div 
            ref={modalRef}
            className="modal-content draggable-modal" 
            style={{
                position: 'fixed',
                top: `${position.y}px`,
                left: `${position.x}px`,
                zIndex: 1001,
                width: '640px',
                maxWidth: '90vw'
            }}
        >
            <div 
                className="modal-header draggable-header"
                onMouseDown={onMouseDown}
            >
                <h3><Icon name="support_agent" /> Assistente de Conteúdo</h3>
                <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
            </div>
            <div className="co-pilot-modal-body">
                <div className="form-group">
                    <label htmlFor="ai-prompt">
                        <span>Comando / Tópico da Pesquisa</span>
                        {config.targetItemName && (
                            <span className="co-pilot-target-item">Música: {config.targetItemName}</span>
                        )}
                    </label>
                    <textarea
                        id="ai-prompt"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Ex: Curiosidades sobre a gravação desta música."
                        disabled={isLoading}
                        rows={4}
                    />
                </div>
                <button
                    onClick={handleGenerate}
                    disabled={isGenerateButtonDisabled}
                    className="btn-confirm"
                    style={{ width: '100%', padding: '12px' }}
                >
                    <Icon name="search"/> {generateButtonText}
                </button>
                <div className={`co-pilot-response-container ${isLoading ? 'loading' : ''}`}>
                    {isLoading ? (
                        <div className="spinner"></div>
                    ) : error ? (
                        <p style={{ color: 'var(--accent-red)' }}>{error}</p>
                    ) : generatedText ? (
                        <p className="co-pilot-response-text">{generatedText}</p>
                    ) : (
                        <span style={{ color: 'var(--text-tertiary)' }}>A resposta da pesquisa aparecerá aqui.</span>
                    )}
                </div>
            </div>
            <div className="modal-footer">
                <button className="btn-confirm" onClick={onClose}>Fechar</button>
            </div>
        </div>
    );
};