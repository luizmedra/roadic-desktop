
import React, { useState, useEffect, useCallback } from 'react';
import { ClockTemplate } from '../../types';
import * as db from '../../db';
import { Icon } from '../Icon';
import { ClockEditorModal } from './ClockEditorModal';

export const ClockManagerModal = ({
    isOpen,
    onClose,
}: {
    isOpen: boolean;
    onClose: () => void;
}) => {
    const [clocks, setClocks] = useState<ClockTemplate[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    
    // Editor State
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [selectedClockId, setSelectedClockId] = useState<string | undefined>(undefined);

    const fetchClocks = useCallback(async () => {
        setIsLoading(true);
        try {
            const data = await db.getAllClockTemplates();
            setClocks(data);
        } catch (e) {
            console.error(e);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            fetchClocks();
        }
    }, [isOpen, fetchClocks]);

    const handleEdit = (id: string) => {
        setSelectedClockId(id);
        setIsEditorOpen(true);
    };

    const handleNew = () => {
        setSelectedClockId(undefined);
        setIsEditorOpen(true);
    };

    const handleDelete = async (id: string) => {
        if (confirm('Tem certeza que deseja excluir este Clock?')) {
            await db.deleteClockTemplate(id);
            fetchClocks();
        }
    };

    const handleSaveCallback = () => {
        fetchClocks(); // Refresh list
    };

    if (!isOpen) return null;

    // If Editor is open, render it ON TOP (or instead of) the list
    if (isEditorOpen) {
        return (
            <ClockEditorModal 
                isOpen={true}
                onClose={() => setIsEditorOpen(false)}
                clockIdToEdit={selectedClockId}
                onSave={handleSaveCallback}
            />
        );
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content large-modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="schedule" /> Gerenciar Clocks (Modelos de Hora)</h3>
                    <button onClick={onClose} className="close-button"><Icon name="close" /></button>
                </div>

                <div className="scheduler-list-view">
                    <div className="scheduler-actions">
                        <button className="btn-add-new-event" onClick={handleNew}>
                            <Icon name="add_circle" /> Criar Novo Clock
                        </button>
                    </div>
                    <div className="scheduler-list-header" style={{ gridTemplateColumns: '3fr 1fr 1fr' }}>
                        <span>Nome do Clock</span>
                        <span>Segmentos</span>
                        <span>Ações</span>
                    </div>
                    <ul className="scheduler-event-list">
                        {isLoading ? (
                            <div className="spinner"></div>
                        ) : clocks.length === 0 ? (
                            <p className="empty-folder-list">Nenhum Clock criado.</p>
                        ) : (
                            clocks.map(clock => (
                                <li key={clock.id} className="scheduled-event-item" style={{ gridTemplateColumns: '3fr 1fr 1fr' }}>
                                    <div className="event-list-info">
                                        <strong className="event-list-name">{clock.name}</strong>
                                    </div>
                                    <div>{clock.items.length} itens</div>
                                    <div className="event-list-controls">
                                        <button className="btn-edit" onClick={() => handleEdit(clock.id)}><Icon name="edit" /> Editar</button>
                                        <button className="btn-delete" onClick={() => handleDelete(clock.id)}><Icon name="delete" /> Excluir</button>
                                    </div>
                                </li>
                            ))
                        )}
                    </ul>
                </div>

                <div className="modal-footer">
                    <button className="btn-confirm" onClick={onClose}>Fechar</button>
                </div>
            </div>
        </div>
    );
};
