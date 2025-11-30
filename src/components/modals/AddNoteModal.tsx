
import React, { useState } from 'react';
import { Icon } from '../Icon';

export const AddNoteModal = ({
    isOpen,
    onClose,
    onConfirm,
}: {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (text: string) => void;
}) => {
    const [noteText, setNoteText] = useState('');

    if (!isOpen) return null;

    const handleConfirm = () => {
        if (noteText.trim()) {
            onConfirm(noteText.trim());
            setNoteText('');
            onClose();
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
                <div className="modal-header">
                    <h3><Icon name="announcement" /> Adicionar Nota / Pause</h3>
                    <button onClick={onClose} className="close-button"><Icon name="close" /></button>
                </div>

                <div className="vignette-modal-body">
                    {/* AVISO DE SEGURANÇA */}
                    <div style={{ 
                        backgroundColor: 'rgba(245, 158, 11, 0.15)', 
                        border: '1px solid #F59E0B', 
                        borderRadius: '6px', 
                        padding: '16px',
                        marginBottom: '16px',
                        display: 'flex',
                        gap: '12px',
                        alignItems: 'flex-start'
                    }}>
                        <Icon name="warning" style={{ color: '#F59E0B', fontSize: '24px' }} />
                        <div>
                            <strong style={{ color: '#F59E0B', display: 'block', marginBottom: '4px' }}>ATENÇÃO: PAUSA NA PROGRAMAÇÃO</strong>
                            <p style={{ fontSize: '13px', color: 'var(--text-primary)', margin: 0, lineHeight: '1.4' }}>
                                Esta função insere um ponto de parada na playlist. A automação será <strong>interrompida</strong> quando chegar neste item, exigindo que o operador dê "Play" manualmente para continuar.
                            </p>
                        </div>
                    </div>

                    <div className="form-group">
                        <label>Descrição da Nota / Comando</label>
                        <input 
                            type="text" 
                            value={noteText} 
                            onChange={(e) => setNoteText(e.target.value)} 
                            placeholder="Ex: Entrar com Locução Ao Vivo..." 
                            autoFocus
                        />
                    </div>
                </div>

                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button 
                        className="btn-confirm" 
                        onClick={handleConfirm} 
                        disabled={!noteText.trim()}
                        style={{ backgroundColor: '#F59E0B', color: '#000' }} // Estilo de alerta no botão
                    >
                        Inserir Pausa
                    </button>
                </div>
            </div>
        </div>
    );
};
