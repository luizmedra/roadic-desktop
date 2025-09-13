import React from 'react';
import { FadeSettings } from '../../types';
import { Icon } from '../Icon';

export const FadeOptionsModal = ({
    isOpen,
    onClose,
    settings,
    onSettingsChange,
} : {
    isOpen: boolean,
    onClose: () => void,
    settings: FadeSettings,
    onSettingsChange: (newSettings: FadeSettings) => void,
}) => {
    if (!isOpen) return null;

    const handleUpdate = (field: keyof FadeSettings, value: any) => {
        onSettingsChange({ ...settings, [field]: value });
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content options-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="auto_fix_high"/> Opções de Transição</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="options-modal-body">
                     <div className="form-group">
                        <label className="checkbox-label" style={{fontSize: '16px', fontWeight: 600}}>
                            <input type="checkbox" checked={settings.enabled} onChange={e => handleUpdate('enabled', e.target.checked)} />
                            Habilitar transição suave (fade) entre as faixas
                        </label>
                    </div>

                    <div className={`options-section ${!settings.enabled ? 'disabled-section' : ''}`}>
                        <h4>Volume Gradativo</h4>
                        <div className="form-row">
                             <div className="form-group">
                                <label>Sobrepôr áudios nos últimos (segundos)</label>
                                <input type="number" min="0" value={settings.overlap} onChange={e => handleUpdate('overlap', Number(e.target.value))} disabled={!settings.enabled} />
                             </div>
                             <div className="form-group">
                                <label>Duração do Fade Out (segundos)</label>
                                <input type="number" min="0" value={settings.fadeOut} onChange={e => handleUpdate('fadeOut', Number(e.target.value))} disabled={!settings.enabled} />
                             </div>
                        </div>
                    </div>

                     <div className={`options-section ${!settings.enabled ? 'disabled-section' : ''}`}>
                        <h4>Proteção para Áudios Curtos</h4>
                         <div className="form-group">
                            <label>Não aplicar fade em faixas com menos de (segundos)</label>
                            <input type="number" min="0" value={settings.minDuration} onChange={e => handleUpdate('minDuration', Number(e.target.value))} disabled={!settings.enabled} />
                            <p className="form-hint">Útil para evitar que vinhetas e jingles sejam cortados pela transição.</p>
                         </div>
                    </div>

                </div>
                <div className="modal-footer">
                    <button className="btn-confirm" onClick={onClose}>Fechar</button>
                </div>
            </div>
        </div>
    );
};
