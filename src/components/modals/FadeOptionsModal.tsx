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
                        <h4>Crossfade Padrão (por Tempo)</h4>
                        <div className="form-row">
                             <div className="form-group">
                                <label>Sobrepôr áudios nos últimos (segundos)</label>
                                <input type="number" min="0" max="30" value={settings.overlap} onChange={e => handleUpdate('overlap', Number(e.target.value))} disabled={!settings.enabled} />
                             </div>
                             <div className="form-group">
                                <label>Duração do Fade Out (segundos)</label>
                                <input type="number" min="0" max="20" value={settings.fadeOut} onChange={e => handleUpdate('fadeOut', Number(e.target.value))} disabled={!settings.enabled} />
                             </div>
                        </div>
                         <div className="form-group" style={{marginTop: '16px'}}>
                            <label>Não aplicar fade em faixas com menos de (segundos)</label>
                            <input type="number" min="0" max="60" value={settings.minDuration} onChange={e => handleUpdate('minDuration', Number(e.target.value))} disabled={!settings.enabled} />
                            <p className="form-hint">Útil para evitar que vinhetas e jingles sejam cortados pela transição.</p>
                         </div>
                    </div>

                    {/* NOVA SEÇÃO: MÚSICA PARA VINHETA */}
                    <div className="form-group" style={{marginTop: '24px'}}>
                        <label className="checkbox-label" style={{fontSize: '16px', fontWeight: 600}}>
                            <input 
                                type="checkbox" 
                                checked={settings.smartTransitionBySilence || false} 
                                onChange={e => handleUpdate('smartTransitionBySilence', e.target.checked)} 
                            />
                            🧠 Transição Inteligente (por Silêncio)
                        </label>
                        <p className="form-hint">Detecta o silêncio no final das músicas para iniciar a próxima faixa, eliminando pausas ou cortes abruptos.</p>
                    </div>

                    <div className={`options-section ${!(settings.smartTransitionBySilence || false) ? 'disabled-section' : ''}`}>
                        <h4>Configurações da Transição Inteligente</h4>
                        <div className="form-row">
                            <div className="form-group">
                                <label>Detecção de Silêncio: {(settings.jingleSilenceThreshold || -40).toFixed(0)} dB</label>
                                <input 
                                    type="range" 
                                    min="-60" 
                                    max="-20" 
                                    step="1" 
                                    value={settings.jingleSilenceThreshold || -40} 
                                    onChange={e => handleUpdate('jingleSilenceThreshold', Number(e.target.value))} 
                                    disabled={!(settings.smartTransitionBySilence || false)} 
                                />
                                <p className="form-hint">Sons abaixo deste nível serão considerados silêncio.</p>
                            </div>
                            <div className="form-group">
                                <label>Tempo Máximo de Silêncio (segundos)</label>
                                <input 
                                    type="number" 
                                    min="0.5" 
                                    max="10" 
                                    step="0.5" 
                                    value={settings.maxSilenceDuration || 2.0} 
                                    onChange={e => handleUpdate('maxSilenceDuration', Number(e.target.value))} 
                                    disabled={!(settings.smartTransitionBySilence || false)} 
                                />
                                <p className="form-hint">Se detectar mais silêncio que isso, inicia fade out automático.</p>
                            </div>
                        </div>
                        <div className="form-row">
                            <div className="form-group">
                                <label>Duração do Fade Out (segundos)</label>
                                <input 
                                    type="number" 
                                    min="0.5" 
                                    max="5" 
                                    step="0.1" 
                                    value={settings.emergencyFadeOut || 1.5} 
                                    onChange={e => handleUpdate('emergencyFadeOut', Number(e.target.value))} 
                                    disabled={!(settings.smartTransitionBySilence || false)} 
                                />
                                <p className="form-hint">Velocidade do fade quando detecta silêncio excessivo.</p>
                            </div>
                            <div className="form-group">
                                <label>Análise nos Últimos (segundos)</label>
                                <input 
                                    type="number" 
                                    min="5" 
                                    max="30" 
                                    step="1" 
                                    value={settings.jingleAnalysisWindow || 10} 
                                    onChange={e => handleUpdate('jingleAnalysisWindow', Number(e.target.value))} 
                                    disabled={!(settings.smartTransitionBySilence || false)} 
                                />
                                <p className="form-hint">Monitora esta janela de tempo para detectar silêncios.</p>
                            </div>
                        </div>
                        
                        {/* PREVIEW DE COMO FUNCIONA */}
                        <div className="form-group" style={{marginTop: '16px', padding: '12px', backgroundColor: 'rgba(0,150,0,0.1)', borderRadius: '8px'}}>
                            <h5 style={{margin: '0 0 8px 0', color: '#00aa00'}}>🔍 Como funciona:</h5>
                            <p style={{margin: 0, fontSize: '14px', lineHeight: '1.4'}}>
                                • Monitora os últimos <strong>{settings.jingleAnalysisWindow || 10}s</strong> da música<br/>
                                • Se detectar <strong>&gt;{settings.maxSilenceDuration || 2}s</strong> de silêncio, inicia fade automático<br/>
                                • Fade de <strong>{settings.emergencyFadeOut || 1.5}s</strong> e dispara a próxima faixa<br/>
                                • <strong>Resultado:</strong> Transição profissional sem "dead air"
                            </p>
                        </div>
                    </div>

                    {/* TRANSIÇÕES INTELIGENTES - VERSÃO CORRIGIDA */}
                    <div className="form-group" style={{marginTop: '24px'}}>
                        <label className="checkbox-label" style={{fontSize: '16px', fontWeight: 600}}>
                            <input 
                                type="checkbox" 
                                checked={settings.smartTransitions || false} 
                                onChange={e => handleUpdate('smartTransitions', e.target.checked)} 
                            />
                            🧠 Habilitar Transições Inteligentes (Experimental)
                        </label>
                        <p className="form-hint">Analisa o final e o início das músicas para escolher a melhor transição automaticamente.</p>
                    </div>

                     <div className={`options-section ${!(settings.smartTransitions || false) ? 'disabled-section' : ''}`}>
                        <h4>Configurações da Análise Inteligente</h4>
                         <div className="form-row">
                            <div className="form-group">
                                <label>Duração da Análise (segundos)</label>
                                <input 
                                    type="number" 
                                    min="1" 
                                    max="10" 
                                    step="0.5" 
                                    value={settings.analysisDuration || 3} 
                                    onChange={e => handleUpdate('analysisDuration', Number(e.target.value))} 
                                    disabled={!(settings.smartTransitions || false)} 
                                />
                             </div>
                              <div className="form-group">
                                <label>Duração da Pausa (segundos)</label>
                                <input 
                                    type="number" 
                                    min="0" 
                                    max="5" 
                                    step="0.1" 
                                    value={settings.pauseDuration || 0.5} 
                                    onChange={e => handleUpdate('pauseDuration', Number(e.target.value))} 
                                    disabled={!(settings.smartTransitions || false)} 
                                />
                             </div>
                        </div>
                        <div className="form-group" style={{marginTop: '16px'}}>
                             <label>Limite de Silêncio para Fim Abrupto: {(settings.silenceThreshold || -45).toFixed(1)} dB</label>
                             <input 
                                type="range" 
                                min="-60" 
                                max="-20" 
                                step="1" 
                                value={settings.silenceThreshold || -45} 
                                onChange={e => handleUpdate('silenceThreshold', Number(e.target.value))} 
                                disabled={!(settings.smartTransitions || false)} 
                             />
                             <p className="form-hint">Níveis abaixo deste valor no final de uma música serão considerados um "corte seco".</p>
                        </div>
                    </div>

                    {/* STATUS E DEBUG */}
                    <div className="form-group" style={{marginTop: '24px', padding: '12px', backgroundColor: 'rgba(0,100,200,0.1)', borderRadius: '8px'}}>
                        <h5 style={{margin: '0 0 8px 0', color: '#0066cc'}}>📊 Status Atual:</h5>
                        <div style={{fontSize: '14px', fontFamily: 'monospace'}}>
                            <div>• Crossfade Padrão: <strong>{settings.enabled ? '✅ Ativo' : '❌ Desativo'}</strong></div>
                            <div>• Transição por Silêncio: <strong>{(settings.smartTransitionBySilence || false) ? '✅ Ativo' : '❌ Desativo'}</strong></div>
                            <div>• Transições Experimentais: <strong>{(settings.smartTransitions || false) ? '✅ Ativo' : '❌ Desativo'}</strong></div>
                        </div>
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn-confirm" onClick={onClose}>Aplicar e Fechar</button>
                </div>
            </div>
        </div>
    );
};