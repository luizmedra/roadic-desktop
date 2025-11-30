
import React, { useState, useEffect, useCallback } from 'react';
import { Encoder } from '../../types';
import { Icon } from '../Icon';
import { VUMeter } from './VUMeter';
import { EncoderEditorModal } from './EncoderEditorModal';

export const TransmissaoModal = ({ 
    isOpen, 
    onClose, 
    encoders, 
    setEncoders,
    analyserNode,
    setConfirmation,
    isBroadcasting,
    onToggleBroadcast,
} : { 
    isOpen: boolean; 
    onClose: () => void; 
    encoders: Encoder[];
    setEncoders: React.Dispatch<React.SetStateAction<Encoder[]>>;
    analyserNode: AnalyserNode | null;
    setConfirmation: (conf: any) => void;
    isBroadcasting: boolean;
    onToggleBroadcast: (activate: boolean) => void;
}) => {
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingEncoder, setEditingEncoder] = useState<Encoder | null>(null);
    const [selectedEncoderId, setSelectedEncoderId] = useState<string | null>(null);
    
    // Estado local para prevenir loops
    const [localBroadcasting, setLocalBroadcasting] = useState(isBroadcasting);
    const [isToggling, setIsToggling] = useState(false);

    // Sincroniza estado local com o prop
    useEffect(() => {
        if (!isToggling) {
            setLocalBroadcasting(isBroadcasting);
        }
    }, [isBroadcasting, isToggling]);

    useEffect(() => {
        if (isOpen) {
            const enabledEncoder = encoders.find(e => e.enabled);
            if (!selectedEncoderId && encoders.length > 0) {
                setSelectedEncoderId(enabledEncoder ? enabledEncoder.id : encoders[0].id);
            }
        }
    }, [isOpen, encoders, selectedEncoderId]);

    const handleToggleBroadcast = useCallback((checked: boolean) => {
        if (isToggling) return;
        
        setIsToggling(true);
        setLocalBroadcasting(checked);
        
        try {
            onToggleBroadcast(checked);
        } catch (error) {
            console.error('[TransmissaoModal] Erro no toggle:', error);
            setLocalBroadcasting(!checked);
        }
        
        setTimeout(() => setIsToggling(false), 500);
    }, [onToggleBroadcast, isToggling]);

    const handleSaveEncoder = (encoder: Encoder) => {
        setEncoders(prev => {
            const isNew = !prev.find(e => e.id === encoder.id);
            let newEncoders = isNew ? [...prev, encoder] : prev.map(e => (e.id === encoder.id ? encoder : e));
    
            // Se o encoder salvo está habilitado, desabilita todos os outros
            if (encoder.enabled) {
                newEncoders = newEncoders.map(e => (e.id === encoder.id ? e : { ...e, enabled: false }));
            }
    
            return newEncoders;
        });
        setIsEditorOpen(false);
        setEditingEncoder(null);
    };

    const handleAddEncoder = () => {
        setEditingEncoder(null);
        setIsEditorOpen(true);
    };

    const handleEditEncoder = () => {
        if (!selectedEncoderId) return;
        const encoderToEdit = encoders.find(e => e.id === selectedEncoderId);
        if (encoderToEdit) {
            setEditingEncoder(encoderToEdit);
            setIsEditorOpen(true);
        }
    };
    
    const handleDeleteEncoder = () => {
        if (!selectedEncoderId) return;
        setConfirmation({
            title: "Confirmar Remoção",
            message: "Tem certeza que deseja remover este codificador?",
            onConfirm: () => {
                setEncoders(prev => prev.filter(e => e.id !== selectedEncoderId));
                setSelectedEncoderId(null);
                setConfirmation(null);
            },
            confirmButtonClass: 'btn-confirm-delete'
        });
    };
    
    // Lógica simplificada e robusta para garantir que apenas um encoder seja habilitado
    const handleEnableEncoder = (idToEnable: string) => {
        setEncoders(prev => prev.map(enc => ({
            ...enc,
            enabled: enc.id === idToEnable
        })));
    }

    if (!isOpen) return null;

    return (
        <>
            <div className="modal-overlay" onClick={onClose}>
                <div className="modal-content transmissao-modal" onClick={(e) => e.stopPropagation()}>
                    <div className="modal-header">
                        <h3><Icon name="podcasts"/> Configurações de Transmissão</h3>
                        <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                    </div>
                    
                    <div className="transmissao-body">
                         <div className="transmissao-master-control">
                            <label className="checkbox-label">
                                <input 
                                    type="checkbox" 
                                    checked={localBroadcasting} 
                                    onChange={e => handleToggleBroadcast(e.target.checked)}
                                    disabled={isToggling}
                                /> 
                                Ativar Transmissão
                                {isToggling && <span style={{marginLeft: '10px', fontSize: '12px', opacity: 0.7}}>Processando...</span>}
                            </label>
                        </div>
                        
                        <div className="encoder-list-container">
                             <div className="encoder-list-header">
                                <span>VU / Status</span>
                                <span>Ativado</span>
                                <span>Nome do Codificador</span>
                                <span>Endereço</span>
                             </div>
                             <ul className="encoder-list">
                                {encoders.length > 0 ? encoders.map(enc => (
                                    <li 
                                        key={enc.id} 
                                        className={`encoder-item ${selectedEncoderId === enc.id ? 'selected' : ''}`}
                                        onClick={() => setSelectedEncoderId(enc.id)}
                                    >
                                        <div className="encoder-status">
                                            {isBroadcasting && enc.enabled ? (
                                                <VUMeter 
                                                    leftAnalyser={analyserNode} 
                                                    rightAnalyser={analyserNode} 
                                                    isActive={isBroadcasting} 
                                                />
                                            ) : (
                                                 <>
                                                    <Icon name={enc.status === 'error' ? 'error' : (enc.status === 'active' ? 'check_circle' : (enc.status === 'connecting' ? 'sync' : 'remove_circle'))} className={enc.status === 'connecting' ? 'spin' : ''} style={{color: enc.status === 'error' ? 'var(--accent-red)' : (enc.status === 'active' ? 'var(--accent-green)' : 'var(--text-tertiary)')}}/>
                                                    <span className={`status-text status-${enc.status}`}>{enc.statusMessage}</span>
                                                </>
                                            )}
                                        </div>
                                        <span><input type="radio" name="encoder-enabled-radio" checked={enc.enabled} onChange={() => handleEnableEncoder(enc.id)} onClick={e => e.stopPropagation()} /></span>
                                        <span>{enc.name}</span>
                                        <span className="encoder-address">{`${enc.address}:${enc.port}`}</span>
                                    </li>
                                )) : (
                                    <li className="empty-encoder-list">Nenhum codificador configurado. Clique em 'Adicionar'.</li>
                                )}
                             </ul>
                        </div>
                        
                        <div className="encoder-controls">
                            <button className="btn-add" onClick={handleAddEncoder}>+ Adicionar</button>
                            <button className="btn-remove" onClick={handleDeleteEncoder} disabled={!selectedEncoderId}>- Remover</button>
                            <button className="btn-edit" onClick={handleEditEncoder} disabled={!selectedEncoderId}><Icon name="edit"/> Editar</button>
                        </div>
                    </div>

                    <div className="modal-footer">
                        <button className="btn-confirm" onClick={onClose}>OK</button>
                    </div>
                </div>
            </div>
            {isEditorOpen && (
                <EncoderEditorModal 
                    onClose={() => setIsEditorOpen(false)} 
                    onSave={handleSaveEncoder}
                    existingEncoder={editingEncoder}
                    setConfirmation={setConfirmation}
                />
            )}
        </>
    );
};
