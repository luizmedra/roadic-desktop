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
                        <h4>Volume Gradativo (Crossfade Padrão)</h4>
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
                         <div className="form-group" style={{marginTop: '16px'}}>
                            <label>Não aplicar fade em faixas com menos de (segundos)</label>
                            <input type="number" min="0" value={settings.minDuration} onChange={e => handleUpdate('minDuration', Number(e.target.value))} disabled={!settings.enabled} />
                            <p className="form-hint">Útil para evitar que vinhetas e jingles sejam cortados pela transição.</p>
                         </div>
                    </div>

                    <div className="form-group" style={{marginTop: '24px'}}>
                        <label className="checkbox-label" style={{fontSize: '16px', fontWeight: 600}}>
                            <input type="checkbox" checked={settings.smartTransitions} onChange={e => handleUpdate('smartTransitions', e.target.checked)} />
                            Habilitar Transições Inteligentes (Experimental)
                        </label>
                        <p className="form-hint">Analisa o final e o início das músicas para escolher a melhor transição (fade, corte seco ou pausa), soando mais profissional.</p>
                    </div>

                     <div className={`options-section ${!settings.smartTransitions ? 'disabled-section' : ''}`}>
                        <h4>Configurações da Análise Inteligente</h4>
                         <div className="form-row">
                            <div className="form-group">
                                <label>Duração da Análise (segundos)</label>
                                <input type="number" min="1" max="10" step="0.5" value={settings.analysisDuration} onChange={e => handleUpdate('analysisDuration', Number(e.target.value))} disabled={!settings.smartTransitions} />
                             </div>
                              <div className="form-group">
                                <label>Duração da Pausa (segundos)</label>
                                <input type="number" min="0" max="5" step="0.1" value={settings.pauseDuration} onChange={e => handleUpdate('pauseDuration', Number(e.target.value))} disabled={!settings.smartTransitions} />
                             </div>
                        </div>
                        <div className="form-group" style={{marginTop: '16px'}}>
                             <label>Limite de Silêncio para Fim Abrupto: {settings.silenceThreshold.toFixed(1)} dB</label>
                             <input type="range" min="-60" max="-20" step="1" value={settings.silenceThreshold} onChange={e => handleUpdate('silenceThreshold', Number(e.target.value))} disabled={!settings.smartTransitions} />
                             <p className="form-hint">Níveis abaixo deste valor no final de uma música serão considerados um "corte seco".</p>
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