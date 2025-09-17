import React, { useState, useEffect, useCallback } from 'react';
import { AILogEntry } from '../../types';
import * as db from '../../db';
import { Icon } from '../Icon';
import { ClearAILogsModal } from './ClearAILogsModal';

export const AILogsModal = ({
    isOpen,
    onClose,
}: {
    isOpen: boolean;
    onClose: () => void;
}) => {
    const [logs, setLogs] = useState<AILogEntry[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isClearModalOpen, setIsClearModalOpen] = useState(false);

    const fetchLogs = useCallback(async () => {
        setIsLoading(true);
        try {
            const fetchedLogs = await db.getAllAILogs();
            setLogs(fetchedLogs);
        } catch (error) {
            console.error("Failed to fetch AI logs:", error);
            setLogs([]);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            fetchLogs();
        }
    }, [isOpen, fetchLogs]);

    const handleClearLogs = async (mode: 'all' | 'range', startDate?: Date, endDate?: Date) => {
        setIsClearModalOpen(false);
        setIsLoading(true);
        try {
            if (mode === 'all') {
                await db.clearAILogs();
            } else if (mode === 'range' && startDate && endDate) {
                await db.deleteAILogsInRange(startDate, endDate);
            }
            await fetchLogs(); // Refresca a lista após a limpeza
        } catch (error) {
            console.error("Failed to clear AI logs:", error);
        } finally {
            setIsLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <>
            <div className="modal-overlay" onClick={onClose}>
                <div className="modal-content large-modal" onClick={(e) => e.stopPropagation()}>
                    <div className="modal-header">
                        <h3><Icon name="history"/> Histórico do Assistente de Conteúdo</h3>
                        <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                    </div>
                    <div className="ai-logs-modal-body">
                        {isLoading ? (
                            <div className="empty-placeholder"><div className="spinner"></div></div>
                        ) : logs.length === 0 ? (
                            <div className="empty-placeholder">
                                <Icon name="chat_error" className="placeholder-icon" />
                                <p>Nenhum registro encontrado.</p>
                                <span>O histórico de interações com a IA aparecerá aqui.</span>
                            </div>
                        ) : (
                            <ul className="ai-log-list">
                                {logs.map(log => (
                                    <li key={log.id} className="ai-log-item">
                                        <div className="ai-log-header">
                                            <span className="ai-log-song">
                                                <Icon name="music_note" /> {log.songName}
                                            </span>
                                            <span>{new Date(log.timestamp).toLocaleString('pt-BR')}</span>
                                        </div>
                                        <p className="ai-log-prompt"><strong>Comando:</strong> {log.prompt}</p>
                                        <p className="ai-log-text">{log.generatedText}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    <div className="modal-footer">
                        <button 
                            className="btn-danger" 
                            style={{ marginRight: 'auto' }} 
                            onClick={() => setIsClearModalOpen(true)}
                            disabled={logs.length === 0 || isLoading}
                        >
                            <Icon name="delete_sweep" /> Limpar Histórico
                        </button>
                        <button className="btn-confirm" onClick={onClose}>Fechar</button>
                    </div>
                </div>
            </div>
            {isClearModalOpen && (
                <ClearAILogsModal
                    isOpen={isClearModalOpen}
                    onClose={() => setIsClearModalOpen(false)}
                    onConfirm={handleClearLogs}
                />
            )}
        </>
    );
};