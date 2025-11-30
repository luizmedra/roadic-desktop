
import React, { useState, useRef, useEffect } from 'react';
import { Icon } from './Icon';
import { VUMeter } from './modals/VUMeter';

// CustomSelect COMPONENT
interface CustomSelectProps {
    options: { value: string; label: string }[];
    selectedValue: string;
    onSelect: (value: string) => void;
    icon: string;
    disabled?: boolean;
    ariaLabel?: string;
}

const CustomSelect = ({ options, selectedValue, onSelect, icon, disabled = false, ariaLabel }: CustomSelectProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const selectedLabel = options.find(opt => opt.value === selectedValue)?.label || 'Nenhuma opção';

    const handleSelect = (value: string) => {
        onSelect(value);
        setIsOpen(false);
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className="custom-select-wrapper" ref={wrapperRef}>
            <button
                className="custom-select-trigger"
                onClick={() => setIsOpen(o => !o)}
                disabled={disabled}
                aria-label={ariaLabel || 'Select an option'}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
            >
                <Icon name={icon} />
                <span className="custom-select-value">{selectedLabel}</span>
                <Icon name="arrow_drop_down" className="custom-select-arrow" />
            </button>
            {isOpen && (
                <ul className="custom-select-options" role="listbox">
                    {options.length > 0 ? options.map(opt => (
                        <li
                            key={opt.value}
                            className={`custom-select-option ${opt.value === selectedValue ? 'selected' : ''}`}
                            onClick={() => handleSelect(opt.value)}
                            role="option"
                            aria-selected={opt.value === selectedValue}
                        >
                            {opt.label}
                        </li>
                    )) : (
                         <li className="custom-select-option disabled">Nenhuma opção disponível</li>
                    )}
                </ul>
            )}
        </div>
    );
};


// MicControls COMPONENT
interface MicControlsProps {
    isMicActive: boolean;
    onToggleMic: () => void;
    inputDevices: MediaDeviceInfo[];
    outputDevices: MediaDeviceInfo[];
    selectedInput: string;
    onInputSelect: (deviceId: string) => void;
    selectedOutput: string;
    onOutputSelect: (deviceId: string) => void;
    monitoringEnabled: boolean;
    onMonitoringChange: (enabled: boolean) => void;
    duckingEnabled: boolean;
    onDuckingChange: (enabled: boolean) => void;
    compressorEnabled: boolean;
    onCompressorChange: (enabled: boolean) => void;
    analyserNode: AnalyserNode | null;
}

export const MicControls = ({
    isMicActive,
    onToggleMic,
    inputDevices,
    outputDevices,
    selectedInput,
    onInputSelect,
    selectedOutput,
    onOutputSelect,
    monitoringEnabled,
    onMonitoringChange,
    duckingEnabled,
    onDuckingChange,
    compressorEnabled,
    onCompressorChange,
    analyserNode,
}: MicControlsProps) => {
    
    const inputOptions = inputDevices.map(device => ({ value: device.deviceId, label: device.label || `Microfone ${inputDevices.indexOf(device) + 1}` }));
    const outputOptions = outputDevices.map(device => ({ value: device.deviceId, label: device.label || `Saída de Áudio ${outputDevices.indexOf(device) + 1}` }));
    
    return (
        <div className={`mic-controls-panel ${isMicActive ? 'active' : ''}`}>
            <button className="mic-air-toggle" onClick={onToggleMic}>
                <span className="mic-air-indicator"></span>
                {isMicActive ? 'NO AR' : 'OFF AIR'}
            </button>
            
            <div className="vu-meter-wrapper">
                {/* CORREÇÃO: Passar apenas leftAnalyser força o VUMeter a duplicar o sinal (modo Mono), 
                    garantindo visualização correta sem conflito de leitura dupla do mesmo nó. */}
                <VUMeter 
                    leftAnalyser={analyserNode} 
                    /* rightAnalyser={undefined} */ 
                    isActive={isMicActive} 
                />
            </div>

            <div className="mic-device-selectors">
                <CustomSelect
                    icon="mic"
                    options={inputOptions}
                    selectedValue={selectedInput}
                    onSelect={onInputSelect}
                    disabled={isMicActive}
                    ariaLabel="Selecionar microfone"
                />
                <CustomSelect
                    icon="headset"
                    options={outputOptions}
                    selectedValue={selectedOutput}
                    onSelect={onOutputSelect}
                    disabled={isMicActive}
                    ariaLabel="Selecionar saída de áudio"
                />
            </div>

            <div className="mic-options-toggles">
                <div className="mic-option-toggle">
                    <input type="checkbox" id="mic-ducking" checked={duckingEnabled} onChange={e => onDuckingChange(e.target.checked)} />
                    <label htmlFor="mic-ducking">Ducking</label>
                </div>
                 <div className="mic-option-toggle">
                    <input type="checkbox" id="mic-compressor" checked={compressorEnabled} onChange={e => onCompressorChange(e.target.checked)} />
                    <label htmlFor="mic-compressor">Compressor</label>
                </div>
                <div className="mic-option-toggle">
                    <input 
                        type="checkbox" 
                        id="mic-monitoring" 
                        checked={monitoringEnabled} 
                        onChange={e => onMonitoringChange(e.target.checked)} 
                        aria-label="Ativar retorno do microfone"
                    />
                    <label htmlFor="mic-monitoring">Monitor</label>
                </div>
            </div>
        </div>
    );
};
