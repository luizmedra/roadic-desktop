import React, { useState, useEffect } from 'react';
import { RepetitionRules } from '../../types';
import { Icon } from '../Icon';

export const RepetitionRulesModal = ({
    isOpen,
    onClose,
    rules,
    onSave,
}: {
    isOpen: boolean;
    onClose: () => void;
    rules: RepetitionRules;
    onSave: (newRules: RepetitionRules) => void;
}) => {
    const [localRules, setLocalRules] = useState(rules);

    useEffect(() => {
        setLocalRules(rules);
    }, [rules, isOpen]);

    const handleUpdate = (field: keyof RepetitionRules, value: any) => {
        setLocalRules(prev => ({ ...prev, [field]: value }));
    };
    
    const handleSave = () => {
        onSave(localRules);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content large-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="rule"/> Regras de Repetição da Playlist</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="options-modal-body">
                     <div className="form-group">
                        <label className="checkbox-label" style={{fontSize: '16px', fontWeight: 600}}>
                            <input type="checkbox" checked={localRules.enabled} onChange={e => handleUpdate('enabled', e.target.checked)} />
                            Habilitar Regras de Repetição Automaticamente
                        </label>
                        <p className="form-hint">Estas regras serão aplicadas ao arrastar áudios para a playlist.</p>
                    </div>

                    <div className={`repetition-group options-section ${!localRules.enabled ? 'disabled-section' : ''}`}>
                        <div className="form-row" style={{alignItems: 'center'}}>
                            <label className="checkbox-label" style={{flex: 2, justifyContent: 'flex-start'}}>
                                <input type="checkbox" checked={localRules.repeatArtistEnabled} onChange={e => handleUpdate('repeatArtistEnabled', e.target.checked)} disabled={!localRules.enabled} /> Não repetir o mesmo artista durante:
                            </label>
                            <div className="form-group" style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                                <input type="number" value={localRules.repeatArtistMinutes} onChange={e => handleUpdate('repeatArtistMinutes', Number(e.target.value))} min="0" disabled={!localRules.enabled || !localRules.repeatArtistEnabled} />
                                <span style={{color: 'var(--text-tertiary)'}}>minutos</span>
                            </div>
                        </div>
                        <div className="form-row" style={{alignItems: 'center'}}>
                            <label className="checkbox-label" style={{flex: 2, justifyContent: 'flex-start'}}>
                                <input type="checkbox" checked={localRules.repeatTrackEnabled} onChange={e => handleUpdate('repeatTrackEnabled', e.target.checked)} disabled={!localRules.enabled} /> Não repetir a mesma faixa durante:
                            </label>
                             <div className="form-group" style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                                <input type="number" value={localRules.repeatTrackMinutes} onChange={e => handleUpdate('repeatTrackMinutes', Number(e.target.value))} min="0" disabled={!localRules.enabled || !localRules.repeatTrackEnabled} />
                                <span style={{color: 'var(--text-tertiary)'}}>minutos</span>
                            </div>
                        </div>
                        <div className="form-row" style={{alignItems: 'center'}}>
                            <label className="checkbox-label" style={{flex: 2, justifyContent: 'flex-start'}}>
                                <input type="checkbox" checked={localRules.repeatAlbumEnabled} onChange={e => handleUpdate('repeatAlbumEnabled', e.target.checked)} disabled={!localRules.enabled} /> Não repetir o mesmo álbum durante:
                            </label>
                            <div className="form-group" style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                                <input type="number" value={localRules.repeatAlbumMinutes} onChange={e => handleUpdate('repeatAlbumMinutes', Number(e.target.value))} min="0" disabled={!localRules.enabled || !localRules.repeatAlbumEnabled} />
                                <span style={{color: 'var(--text-tertiary)'}}>minutos</span>
                            </div>
                        </div>
                        <div style={{ paddingLeft: '28px', marginTop: '4px' }}>
                            <label className="checkbox-label">
                                <input type="checkbox" checked={localRules.compareAlbumsSameArtistOnly} onChange={e => handleUpdate('compareAlbumsSameArtistOnly', e.target.checked)} disabled={!localRules.enabled || !localRules.repeatAlbumEnabled} /> Só comparar álbuns do mesmo artista
                            </label>
                        </div>
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleSave}>Salvar Regras</button>
                </div>
            </div>
        </div>
    );
};