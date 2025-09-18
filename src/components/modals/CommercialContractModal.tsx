// src/components/modals/CommercialContractModal.tsx

import React, { useState, useEffect } from 'react';
import { CommercialContract, FileNode, LibraryTree } from '../../types';
import { Icon } from '../Icon';
import { TimeInput } from './TimeInput';
import { FileSelectorModal } from './FileSelectorModal';

const getLocalDateString = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

export const CommercialContractModal = ({
    isOpen,
    onClose,
    contracts,
    onSaveContract,
    onDeleteContract,
    libraryTree,
}: {
    isOpen: boolean;
    onClose: () => void;
    contracts: CommercialContract[];
    onSaveContract: (contract: CommercialContract) => void;
    onDeleteContract: (id: string) => void;
    libraryTree: LibraryTree;
}) => {
    const [view, setView] = useState<'list' | 'form'>('list');
    const [currentContract, setCurrentContract] = useState<CommercialContract | null>(null);
    const [formKey, setFormKey] = useState(0);
    const [isFileSelectorOpen, setIsFileSelectorOpen] = useState(false);

    const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    
    const commercialLibraryTree = React.useMemo(() => {
        const tree: LibraryTree = {};
        if (libraryTree['Spots Comerciais']) {
            tree['Spots Comerciais'] = libraryTree['Spots Comerciais'];
        }
        return tree;
    }, [libraryTree]);

    useEffect(() => {
        if (isOpen) {
            setView('list');
            setCurrentContract(null);
        }
    }, [isOpen]);

    const handleOpenForm = (contract: CommercialContract | null) => {
        if (contract) {
            setCurrentContract(JSON.parse(JSON.stringify(contract)));
        } else {
            const today = getLocalDateString(new Date());
            const defaultContract: CommercialContract = {
                id: `contract_${Date.now()}`,
                clientName: 'Novo Cliente',
                spotPath: '',
                spotName: '',
                totalInsertions: 100,
                currentInsertions: 0,
                startDate: today,
                endDate: today,
                startTime: '00:00',
                endTime: '23:59',
                days: [0, 1, 2, 3, 4, 5, 6],
                enabled: true,
            };
            setCurrentContract(defaultContract);
        }
        setFormKey(k => k + 1);
        setView('form');
    };

    const handleSave = () => {
        if (currentContract) {
            onSaveContract(currentContract);
        }
        setView('list');
        setCurrentContract(null);
    };

    const handleCancel = () => {
        setView('list');
        setCurrentContract(null);
    };

    const handleUpdateField = (field: keyof CommercialContract, value: any) => {
        if (currentContract) {
             setCurrentContract(prev => prev ? { ...prev, [field]: value } : null);
        }
    };
    
    const handleDayToggle = (dayIndex: number) => {
        if (!currentContract) return;
        const newDays = currentContract.days.includes(dayIndex)
            ? currentContract.days.filter(d => d !== dayIndex)
            : [...currentContract.days, dayIndex].sort();
        handleUpdateField('days', newDays);
    };

    const handleFileSelected = (fileNode: FileNode) => {
        handleUpdateField('spotPath', fileNode.path);
        handleUpdateField('spotName', fileNode.name);
    };
    
    if (!isOpen) return null;

    const getStatus = (contract: CommercialContract) => {
        if (!contract.enabled) return { text: 'Desativado', color: 'var(--text-tertiary)'};
        const now = new Date();
        const today = getLocalDateString(now);
        const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        
        if (contract.endDate < today) return { text: 'Expirado', color: 'var(--accent-pink)'};
        if (contract.startDate > today) return { text: 'Agendado', color: 'var(--accent-blue)'};
        if (contract.currentInsertions >= contract.totalInsertions) return { text: 'Concluído', color: 'var(--accent-green)'};
        if (contract.startTime <= currentTime && contract.endTime >= currentTime && contract.days.includes(now.getDay())) {
            return { text: 'Ativo', color: 'var(--accent-green)'};
        }
        return { text: 'Pausado (Fora do Horário)', color: 'var(--text-secondary)'};
    };

    return (
        <>
            <div className="modal-overlay" onClick={onClose}>
                <div className="modal-content large-modal program-modal" onClick={(e) => e.stopPropagation()}>
                    <div className="modal-header">
                        <h3><Icon name="request_quote" /> {view === 'list' ? 'Gerenciador de Contratos' : 'Editar Contrato'}</h3>
                        <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                    </div>
                    
                    {view === 'list' ? (
                        <div className="program-list-view">
                            <div className="program-actions">
                                <button className="btn-add-new-program" onClick={() => handleOpenForm(null)}>
                                    <Icon name="add_circle" /> Adicionar Novo Contrato
                                </button>
                            </div>
                            <div className="program-list-header" style={{gridTemplateColumns: '2fr 2fr 1.5fr 1fr 1fr'}}>
                                <span>Cliente</span>
                                <span>Spot</span>
                                <span>Progresso</span>
                                <span>Status</span>
                                <span>Controles</span>
                            </div>
                            <ul className="program-list">
                                {contracts.length === 0 ? (
                                    <p className="empty-folder-list">Nenhum contrato cadastrado.</p>
                                ) : (
                                    [...contracts].sort((a,b) => a.clientName.localeCompare(b.clientName)).map(contract => {
                                        const status = getStatus(contract);
                                        const progressPercentage = contract.totalInsertions > 0 ? (contract.currentInsertions / contract.totalInsertions) * 100 : 0;
                                        return (
                                            <li key={contract.id} className="program-item" style={{gridTemplateColumns: '2fr 2fr 1.5fr 1fr 1fr'}}>
                                                <div className="program-list-info">
                                                    <strong className="program-list-name">{contract.clientName}</strong>
                                                    <span className="program-list-details">
                                                        {contract.startDate.split('-').reverse().join('/')} a {contract.endDate.split('-').reverse().join('/')}
                                                    </span>
                                                </div>
                                                <span title={contract.spotPath}>{contract.spotName}</span>
                                                <div>
                                                    <span>{contract.currentInsertions} / {contract.totalInsertions}</span>
                                                    <div className="contract-progress-container">
                                                        <div className="contract-progress-fill" style={{ width: `${progressPercentage}%` }}></div>
                                                    </div>
                                                </div>
                                                <span style={{ color: status.color, fontWeight: 600 }}>{status.text}</span>
                                                <div className="program-list-controls">
                                                    <button className="btn-edit" onClick={() => handleOpenForm(contract)}><Icon name="edit" /> Editar</button>
                                                    <button className="btn-delete" onClick={() => onDeleteContract(contract.id)}><Icon name="delete" /> Excluir</button>
                                                </div>
                                            </li>
                                        );
                                    })
                                )}
                            </ul>
                        </div>
                    ) : (
                    currentContract && (
                        <div className="program-form-view" key={formKey}>
                            <div className="form-row">
                                <div className="form-group flex-2">
                                    <label>Nome do Cliente</label>
                                    <input type="text" value={currentContract.clientName} onChange={e => handleUpdateField('clientName', e.target.value)} />
                                </div>
                                <div className="form-group">
                                    <label>Total de Inserções</label>
                                    <input type="number" min="1" value={currentContract.totalInsertions} onChange={e => handleUpdateField('totalInsertions', parseInt(e.target.value) || 1)} />
                                </div>
                            </div>
                            
                            <div className="form-group">
                                <label>Spot Comercial</label>
                                <div className="selected-file-display">
                                    <Icon name="audio_file" />
                                    <span title={currentContract.spotPath}>{currentContract.spotName || 'Nenhum spot selecionado'}</span>
                                    <button onClick={() => setIsFileSelectorOpen(true)}>Selecionar...</button>
                                </div>
                            </div>
                            
                            <div className="form-row">
                                <div className="form-group">
                                    <label>Data de Início</label>
                                    <input type="date" value={currentContract.startDate} onChange={e => handleUpdateField('startDate', e.target.value)} />
                                </div>
                                <div className="form-group">
                                    <label>Data de Fim</label>
                                    <input type="date" value={currentContract.endDate} onChange={e => handleUpdateField('endDate', e.target.value)} />
                                </div>
                            </div>
                            <div className="form-row">
                                <TimeInput label="Veicular Apenas Das" value={currentContract.startTime} onChange={(newTime) => handleUpdateField('startTime', newTime)} />
                                <TimeInput label="Até As" value={currentContract.endTime} onChange={(newTime) => handleUpdateField('endTime', newTime)} />
                            </div>

                            <div className="form-group">
                                <label>Dias da Semana para Veiculação</label>
                                <div className="day-selector">
                                    {weekDays.map((day, index) => (
                                        <button
                                            key={day}
                                            className={`day-btn ${currentContract.days.includes(index) ? 'selected' : ''}`}
                                            onClick={() => handleDayToggle(index)}
                                        >
                                            {day}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="form-group">
                                <label className="checkbox-label"><input type="checkbox" checked={currentContract.enabled} onChange={e => handleUpdateField('enabled', e.target.checked)} /> Contrato Ativo</label>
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
                                <button className="btn-confirm" onClick={handleSave}>Salvar Contrato</button>
                            </>
                        )}
                    </div>
                </div>
            </div>
            {isFileSelectorOpen && (
                <FileSelectorModal 
                    isOpen={isFileSelectorOpen}
                    onClose={() => setIsFileSelectorOpen(false)}
                    libraryTree={commercialLibraryTree}
                    onSelectFile={handleFileSelected}
                />
            )}
        </>
    );
};