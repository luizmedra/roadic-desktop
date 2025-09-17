import React, { useState } from 'react';
import { Icon } from '../Icon';

const getLocalDateString = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

export const ClearAILogsModal = ({
    isOpen,
    onClose,
    onConfirm,
}: {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (mode: 'all' | 'range', startDate?: Date, endDate?: Date) => void;
}) => {
    const [mode, setMode] = useState<'all' | 'range'>('all');
    const [startDate, setStartDate] = useState(() => getLocalDateString(new Date()));
    const [endDate, setEndDate] = useState(() => getLocalDateString(new Date()));

    const handleConfirm = () => {
        if (mode === 'all') {
            onConfirm('all');
        } else {
            const start = new Date(startDate);
            start.setHours(0, 0, 0, 0);

            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            
            if (start <= end) {
                onConfirm('range', start, end);
            }
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" style={{ zIndex: 1500 }} onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="delete_sweep" /> Limpar Histórico de IA</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="vignette-modal-body">
                    <div className="form-group">
                        <label>Selecione uma opção de limpeza:</label>
                        <div className="radio-group">
                            <label>
                                <input type="radio" name="clear-mode" value="all" checked={mode === 'all'} onChange={() => setMode('all')} />
                                Limpar todo o histórico
                            </label>
                            <label>
                                <input type="radio" name="clear-mode" value="range" checked={mode === 'range'} onChange={() => setMode('range')} />
                                Limpar em um período específico
                            </label>
                        </div>
                    </div>

                    <div className={`form-row ${mode === 'range' ? '' : 'disabled-section'}`}>
                        <div className="form-group">
                            <label htmlFor="clear-start-date">Data de Início</label>
                            <input type="date" id="clear-start-date" value={startDate} onChange={e => setStartDate(e.target.value)} disabled={mode !== 'range'} />
                        </div>
                        <div className="form-group">
                            <label htmlFor="clear-end-date">Data de Fim</label>
                            <input type="date" id="clear-end-date" value={endDate} onChange={e => setEndDate(e.target.value)} disabled={mode !== 'range'} />
                        </div>
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm-delete" onClick={handleConfirm}>Confirmar Limpeza</button>
                </div>
            </div>
        </div>
    );
};