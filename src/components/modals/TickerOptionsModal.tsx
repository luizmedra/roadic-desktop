import React, { useState, useEffect, useRef } from 'react';
import { TickerModule } from '../../types';
import { Icon } from '../Icon';

export const TickerOptionsModal = ({
    isOpen,
    onClose,
    modules,
    onModulesChange,
}: {
    isOpen: boolean;
    onClose: () => void;
    modules: TickerModule[];
    onModulesChange: (modules: TickerModule[]) => void;
}) => {
    const [localModules, setLocalModules] = useState(modules);
    const lastEnabledConfigRef = useRef(modules.filter(m => m.enabled));
    
    const isTickerEnabled = localModules.some(m => m.enabled);

    useEffect(() => {
        setLocalModules(modules);
        if (modules.some(m => m.enabled)) {
            lastEnabledConfigRef.current = modules.filter(m => m.enabled);
        }
    }, [isOpen, modules]);

    const handleModuleToggle = (id: TickerModule['id']) => {
        setLocalModules(prev =>
            prev.map(m => (m.id === id ? { ...m, enabled: !m.enabled } : m))
        );
    };

    const handleMasterToggle = (enabled: boolean) => {
        if (enabled) {
            // Se estiver ligando, restaura a última configuração ou um padrão sensível
            if (lastEnabledConfigRef.current.length === 0) {
                // Habilita os dois primeiros módulos como padrão se nada estava habilitado antes
                setLocalModules(prev => prev.map((m, i) => ({...m, enabled: i < 2})));
            } else {
                const lastEnabledIds = new Set(lastEnabledConfigRef.current.map(m => m.id));
                setLocalModules(prev => prev.map(m => ({...m, enabled: lastEnabledIds.has(m.id)})));
            }
        } else {
            // Se estiver desligando, primeiro salva a configuração atual e depois desabilita todos
            lastEnabledConfigRef.current = localModules.filter(m => m.enabled);
            setLocalModules(prev => prev.map(m => ({ ...m, enabled: false })));
        }
    };

    const handleSave = () => {
        onModulesChange(localModules);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="linear_scale" /> Opções do Gerador de Caracteres (Ticker)</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="options-modal-body">
                    <div className="form-group">
                        <label className="checkbox-label" style={{fontSize: '16px', fontWeight: 600}}>
                            <input
                                type="checkbox"
                                checked={isTickerEnabled}
                                onChange={e => handleMasterToggle(e.target.checked)}
                            />
                            Habilitar Ticker na parte inferior da tela
                        </label>
                    </div>

                    <div className={`options-section ${!isTickerEnabled ? 'disabled-section' : ''}`}>
                        <h4>Módulos de Conteúdo</h4>
                        <div className="ticker-options-list">
                            {localModules.map(module => (
                                <label key={module.id} className="checkbox-label">
                                    <input
                                        type="checkbox"
                                        checked={module.enabled}
                                        onChange={() => handleModuleToggle(module.id)}
                                        disabled={!isTickerEnabled}
                                    />
                                    {module.label}
                                </label>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleSave}>Salvar</button>
                </div>
            </div>
        </div>
    );
};
