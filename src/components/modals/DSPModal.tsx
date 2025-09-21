// src/components/modals/DSPModal.tsx

import React, { useState, useEffect } from 'react';
import { DSPSettings } from '../../types';
import { Icon } from '../Icon';

const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQ_PRESETS: { [key: string]: { [key: string]: number } } = {
    'Manual': {},
    'Flat': { '32': 0, '64': 1.5, '125': 0.8, '250': 0, '500': -0.5, '1000': -0.5, '2000': 0, '4000': 0.8, '8000': 1.5, '16000': 2.0 },
    'Bass Boost': { '32': 6, '64': 5, '125': 4, '250': 2 },
    'Bass Reducer': { '32': -6, '64': -5, '125': -4, '250': -2 },
    'Vocal Booster': { '500': 2, '1000': 3, '2000': 4, '4000': 3 },
    'Treble Booster': { '2000': 2, '4000': 4, '8000': 5, '16000': 6 },
    'Treble Reducer': { '4000': -3, '8000': -4, '16000': -5 },
    'Loudness': { '64': 4, '125': 2, '8000': 2, '16000': 4 },
    'Rock': { '64': 4, '125': 2, '1000': -2, '4000': 2, '8000': 4 },
    'Pop': { '125': -2, '250': 2, '1000': 4, '2000': 4, '4000': 2 },
};


export const DSPModal = ({
    isOpen,
    onClose,
    settings,
    onSettingsChange,
}: {
    isOpen: boolean;
    onClose: () => void;
    settings: DSPSettings;
    onSettingsChange: (newSettings: DSPSettings) => void;
}) => {
    const [localSettings, setLocalSettings] = useState(settings);

    useEffect(() => {
        setLocalSettings(settings);
    }, [settings, isOpen]);

    const handleUpdate = (section: 'eq' | 'compressor', field: string, value: any) => {
        const newSettings = { ...localSettings };
        (newSettings[section] as any)[field] = value;

        if (section === 'eq' && field === 'preset') {
            const presetName = value as string;
            const presetValues = EQ_PRESETS[presetName];
            if (presetName !== 'Manual' && presetValues) {
                // Base zerada para garantir que os presets sejam aplicados de forma limpa
                const flatBands = { '32': 0, '64': 0, '125': 0, '250': 0, '500': 0, '1000': 0, '2000': 0, '4000': 0, '8000': 0, '16000': 0 };
                const newBands = { ...flatBands };
                for (const freq in presetValues) {
                    newBands[freq] = presetValues[freq];
                }
                newSettings.eq.bands = newBands;
            }
        } else if (section === 'eq' && field === 'bands') {
             newSettings.eq.preset = 'Manual';
        }
        
        setLocalSettings(newSettings);
    };

    const handleBandChange = (freq: number, value: number) => {
        const newBands = { ...localSettings.eq.bands, [freq.toString()]: value };
        handleUpdate('eq', 'bands', newBands);
    };

    const handleSave = () => {
        onSettingsChange(localSettings);
        onClose();
    };

    const formatFreqLabel = (freq: number) => {
        return freq >= 1000 ? `${freq / 1000}k` : `${freq}`;
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content dsp-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="equalizer"/> Processamento de Áudio (DSP)</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="dsp-modal-body">
                    <div className="dsp-section">
                        <div className="dsp-section-header">
                            <h4>Equalizador Gráfico</h4>
                            <label className="checkbox-label">
                                <input type="checkbox" checked={localSettings.eq.enabled} onChange={e => handleUpdate('eq', 'enabled', e.target.checked)} /> Ativar
                            </label>
                        </div>
                        <div className={`form-group ${!localSettings.eq.enabled ? 'disabled-section' : ''}`}>
                            <label>Pré-ajustes</label>
                            <select value={localSettings.eq.preset} onChange={e => handleUpdate('eq', 'preset', e.target.value)}>
                                {Object.keys(EQ_PRESETS).map(name => <option key={name} value={name}>{name}</option>)}
                            </select>
                        </div>
                        <div className={`eq-controls ${!localSettings.eq.enabled ? 'disabled-section' : ''}`}>
                            {EQ_BANDS.map(freq => (
                                <div className="eq-band" key={freq}>
                                    <span className="band-value">{(localSettings.eq.bands[freq.toString()] || 0).toFixed(1)}</span>
                                    <div className="slider-container">
                                        <input
                                            type="range"
                                            className="vertical-slider"
                                            min="-12"
                                            max="12"
                                            step="0.1"
                                            value={localSettings.eq.bands[freq.toString()] || 0}
                                            onChange={e => handleBandChange(freq, parseFloat(e.target.value))}
                                        />
                                    </div>
                                    <span className="band-label">{formatFreqLabel(freq)}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="dsp-section">
                        <div className="dsp-section-header">
                            <h4>Compressor de Dinâmica</h4>
                            <label className="checkbox-label">
                                <input type="checkbox" checked={localSettings.compressor.enabled} onChange={e => handleUpdate('compressor', 'enabled', e.target.checked)} /> Ativar
                            </label>
                        </div>
                        <div className={`compressor-controls ${!localSettings.compressor.enabled ? 'disabled-section' : ''}`}>
                             <div className="form-group">
                                <label>Limite (Threshold): {localSettings.compressor.threshold.toFixed(1)} dB</label>
                                <input type="range" min="-80" max="0" step="0.1" value={localSettings.compressor.threshold} onChange={e => handleUpdate('compressor', 'threshold', parseFloat(e.target.value))} />
                            </div>
                            <div className="form-group">
                                <label>Taxa (Ratio): {localSettings.compressor.ratio.toFixed(1)}:1</label>
                                <input type="range" min="1" max="20" step="0.1" value={localSettings.compressor.ratio} onChange={e => handleUpdate('compressor', 'ratio', parseFloat(e.target.value))} />
                            </div>
                             <div className="form-group">
                                <label>Ataque (Attack): {(localSettings.compressor.attack * 1000).toFixed(1)} ms</label>
                                <input type="range" min="0.001" max="0.2" step="0.001" value={localSettings.compressor.attack} onChange={e => handleUpdate('compressor', 'attack', parseFloat(e.target.value))} />
                            </div>
                             <div className="form-group">
                                <label>Soltar (Release): {(localSettings.compressor.release * 1000).toFixed(0)} ms</label>
                                <input type="range" min="0.05" max="1" step="0.01" value={localSettings.compressor.release} onChange={e => handleUpdate('compressor', 'release', parseFloat(e.target.value))} />
                            </div>
                            <div className="form-group">
                                <label>Curva (Knee): {localSettings.compressor.knee.toFixed(1)} dB</label>
                                <input type="range" min="0" max="40" step="0.1" value={localSettings.compressor.knee} onChange={e => handleUpdate('compressor', 'knee', parseFloat(e.target.value))} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleSave}>Salvar e Fechar</button>
                </div>
            </div>
        </div>
    );
};