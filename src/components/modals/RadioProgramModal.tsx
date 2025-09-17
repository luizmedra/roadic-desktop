import React, { useState, useEffect } from 'react';
import { RadioProgram } from '../../types';
import { Icon } from '../Icon';
import { TimeInput } from './TimeInput';

export const RadioProgramModal = ({
    isOpen,
    onClose,
    programs,
    onSaveProgram,
    onDeleteProgram,
}: {
    isOpen: boolean;
    onClose: () => void;
    programs: RadioProgram[];
    onSaveProgram: (program: RadioProgram) => void;
    onDeleteProgram: (id: string) => void;
}) => {
    const [view, setView] = useState<'list' | 'form'>('list');
    const [currentProgram, setCurrentProgram] = useState<RadioProgram | null>(null);
    const [formKey, setFormKey] = useState(0);

    const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

    useEffect(() => {
        if (isOpen) {
            setView('list');
            setCurrentProgram(null);
        }
    }, [isOpen]);

    const handleOpenForm = (program: RadioProgram | null) => {
        if (program) {
            setCurrentProgram(JSON.parse(JSON.stringify(program)));
        } else {
            const defaultProgram: RadioProgram = {
                id: `prog_${Date.now()}`,
                name: 'Novo Programa',
                days: [1, 2, 3, 4, 5],
                startTime: '08:00',
                endTime: '10:00',
                announcer: 'Locutor Padrão',
            };
            setCurrentProgram(defaultProgram);
        }
        setFormKey(k => k + 1);
        setView('form');
    };

    const handleSave = () => {
        if (currentProgram) {
            onSaveProgram(currentProgram);
        }
        setView('list');
        setCurrentProgram(null);
    };

    const handleCancel = () => {
        setView('list');
        setCurrentProgram(null);
    };

    const handleUpdateField = (field: keyof RadioProgram, value: any) => {
        if (currentProgram) {
             setCurrentProgram(prev => prev ? { ...prev, [field]: value } : null);
        }
    };
    
    const handleDayToggle = (dayIndex: number) => {
        if (!currentProgram) return;
        const newDays = currentProgram.days.includes(dayIndex)
            ? currentProgram.days.filter(d => d !== dayIndex)
            : [...currentProgram.days, dayIndex].sort();
        handleUpdateField('days', newDays);
    };
    
    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content program-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="event_note" /> {view === 'list' ? 'Programação da Rádio' : 'Editar Programa'}</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                
                {view === 'list' ? (
                    <div className="program-list-view">
                        <div className="program-actions">
                            <button className="btn-add-new-program" onClick={() => handleOpenForm(null)}>
                                <Icon name="add_circle" /> Adicionar Novo Programa
                            </button>
                        </div>
                        <div className="program-list-header">
                            <span>Programa</span>
                            <span>Horário</span>
                            <span>Locutor</span>
                            <span>Controles</span>
                        </div>
                        <ul className="program-list">
                            {programs.length === 0 ? (
                                <p className="empty-folder-list">Nenhum programa cadastrado.</p>
                            ) : (
                                [...programs].sort((a,b) => a.startTime.localeCompare(b.startTime)).map(program => (
                                    <li key={program.id} className="program-item">
                                        <div className="program-list-info">
                                            <strong className="program-list-name">{program.name}</strong>
                                            <span className="program-list-details">
                                                {program.days.map(d => weekDays[d]).join(', ')}
                                            </span>
                                        </div>
                                        <span>{program.startTime} - {program.endTime}</span>
                                        <span>{program.announcer}</span>
                                        <div className="program-list-controls">
                                            <button className="btn-edit" onClick={() => handleOpenForm(program)}><Icon name="edit" /> Editar</button>
                                            <button className="btn-delete" onClick={() => onDeleteProgram(program.id)}><Icon name="delete" /> Excluir</button>
                                        </div>
                                    </li>
                                ))
                            )}
                        </ul>
                    </div>
                ) : (
                   currentProgram && (
                    <div className="program-form-view" key={formKey}>
                        <div className="form-row">
                            <div className="form-group flex-2">
                                <label>Nome do Programa</label>
                                <input type="text" value={currentProgram.name} onChange={e => handleUpdateField('name', e.target.value)} />
                            </div>
                            <div className="form-group flex-2">
                                <label>Nome do Locutor</label>
                                <input type="text" value={currentProgram.announcer} onChange={e => handleUpdateField('announcer', e.target.value)} />
                            </div>
                        </div>
                        <div className="form-row">
                            <TimeInput label="Horário de Início (HH:MM)" value={currentProgram.startTime} onChange={(newTime) => handleUpdateField('startTime', newTime)} />
                            <TimeInput label="Horário de Término (HH:MM)" value={currentProgram.endTime} onChange={(newTime) => handleUpdateField('endTime', newTime)} />
                        </div>

                        <div className="form-group">
                            <label>Dias da Semana</label>
                            <div className="day-selector">
                                {weekDays.map((day, index) => (
                                    <button
                                        key={day}
                                        className={`day-btn ${currentProgram.days.includes(index) ? 'selected' : ''}`}
                                        onClick={() => handleDayToggle(index)}
                                    >
                                        {day}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                   )
                )}

                <div className="modal-footer">
                     {view === 'list' ? (
                        <button className="btn-confirm" onClick={onClose}>Fechar</button>
                    ) : (
                        <>
                            <button className="btn-cancel" onClick={handleCancel}>Cancelar</button>
                            <button className="btn-confirm" onClick={handleSave}>Salvar Programa</button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};