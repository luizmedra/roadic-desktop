import React, { useState, useMemo, useRef } from 'react';
import { TeaserConfig, LibraryTree, FileNode } from '../../types';
import { VIGNETTE_CATEGORIES, findNodeByPath } from '../../utils';
import { Icon } from '../Icon';
import { FileSelectorModal } from './FileSelectorModal';

export const TeaserModal = ({
    isOpen,
    onClose,
    onInsertTeaser,
    libraryTree,
} : {
    isOpen: boolean,
    onClose: () => void;
    onInsertTeaser: (config: TeaserConfig) => Promise<void>;
    libraryTree: LibraryTree;
}) => {
    const [config, setConfig] = useState<TeaserConfig>({
        openingVignettePath: null,
        closingVignettePath: null,
        lookAheadCount: 5,
        snippetCount: 2,
        snippetDuration: 7,
        minTrackDuration: 50,
        maxTrackDuration: 1200,
        crossfadeDuration: 1.0,
    });
    const [isOpeningVignetteSelectorOpen, setIsOpeningVignetteSelectorOpen] = useState(false);
    const [isClosingVignetteSelectorOpen, setIsClosingVignetteSelectorOpen] = useState(false);
    const presetInputRef = useRef<HTMLInputElement>(null);
    const [isInserting, setIsInserting] = useState(false);

    const openingVignetteNode = config.openingVignettePath ? findNodeByPath(config.openingVignettePath, libraryTree) : null;
    const closingVignetteNode = config.closingVignettePath ? findNodeByPath(config.closingVignettePath, libraryTree) : null;
    
    const vignetteLibraryTree = useMemo(() => {
        const tree: LibraryTree = {};
        VIGNETTE_CATEGORIES.forEach(cat => {
            if (libraryTree[cat]) {
                tree[cat] = libraryTree[cat];
            }
        });
        return tree;
    }, [libraryTree]);

    const updateConfig = (field: keyof TeaserConfig, value: any) => {
        setConfig(prev => ({ ...prev, [field]: value }));
    };

    const handleConfirm = async () => {
        setIsInserting(true);
        try {
            await onInsertTeaser(config);
            onClose();
        } finally {
            setIsInserting(false);
        }
    };

    const handleSavePreset = async () => {
        const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
        const suggestedName = 'teaser_preset.rtz';
        try {
            const handle = await window.showSaveFilePicker({ suggestedName, types: [{ description: 'Roadic Teaser Preset', accept: { 'application/json': ['.rtz'] } }] });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
        } catch (err) {
            console.warn("Save preset failed", err);
        }
    };
    
    const handleLoadPreset = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) return;
        const file = e.target.files[0];
        try {
            const content = await file.text();
            const loadedConfig = JSON.parse(content);
            setConfig(loadedConfig);
        } catch (err) {
            console.error("Failed to load or parse teaser preset:", err);
        } finally {
            if (e.target) e.target.value = '';
        }
    };

    if (!isOpen) return null;

    return (
        <>
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content large-modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="movie"/> Criador de Teaser</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>

                <div className="playlist-generator-body">
                    <div className="form-group">
                        <label>Vinheta de Início (Opcional)</label>
                        <div className="selected-file-display">
                            <Icon name="audio_file" />
                            <span title={config.openingVignettePath || undefined}>{openingVignetteNode?.name || 'Nenhuma vinheta selecionada'}</span>
                            <button onClick={() => setIsOpeningVignetteSelectorOpen(true)}>Selecionar...</button>
                        </div>
                    </div>
                    <div className="form-group">
                        <label>Vinheta de Fim (Opcional)</label>
                         <div className="selected-file-display">
                            <Icon name="audio_file" />
                            <span title={config.closingVignettePath || undefined}>{closingVignetteNode?.name || 'Nenhuma vinheta selecionada'}</span>
                            <button onClick={() => setIsClosingVignetteSelectorOpen(true)}>Selecionar...</button>
                        </div>
                    </div>

                    <div className="options-section">
                         <h4>Configurações dos Trechos</h4>
                         <div className="form-row">
                             <div className="form-group">
                                <label>Máximo de faixas para analisar</label>
                                <input type="number" min="1" value={config.lookAheadCount} onChange={e => updateConfig('lookAheadCount', Number(e.target.value))}/>
                             </div>
                             <div className="form-group">
                                <label>Número de faixas no teaser</label>
                                <input type="number" min="1" value={config.snippetCount} onChange={e => updateConfig('snippetCount', Number(e.target.value))}/>
                             </div>
                              <div className="form-group">
                                <label>Duração de cada trecho (seg)</label>
                                <input type="number" min="1" value={config.snippetDuration} onChange={e => updateConfig('snippetDuration', Number(e.target.value))}/>
                             </div>
                        </div>
                    </div>

                    <details className="options-section" open>
                        <summary style={{cursor: 'pointer', fontWeight: 600}}>Transições e Exceções</summary>
                         <div className="form-row" style={{paddingTop: '16px'}}>
                            <div className="form-group">
                                <label>Duração da Transição (seg)</label>
                                <input type="number" min="0" step="0.1" value={config.crossfadeDuration} onChange={e => updateConfig('crossfadeDuration', Number(e.target.value))}/>
                             </div>
                             <div className="form-group">
                                <label>Excluir faixas com menos de (seg)</label>
                                <input type="number" min="0" value={config.minTrackDuration} onChange={e => updateConfig('minTrackDuration', Number(e.target.value))}/>
                             </div>
                             <div className="form-group">
                                <label>Excluir faixas com mais de (seg)</label>
                                <input type="number" min="0" value={config.maxTrackDuration} onChange={e => updateConfig('maxTrackDuration', Number(e.target.value))}/>
                             </div>
                        </div>
                    </details>
                </div>

                <div className="modal-footer">
                    <div className="preset-controls nav-item-dropdown">
                        <button className="btn-secondary"><Icon name="tune"/> Pré-ajuste</button>
                        <div className="dropdown-content">
                            <div className="dropdown-item" onClick={() => presetInputRef.current?.click()}><Icon name="folder_open"/> Carregar...</div>
                            <div className="dropdown-item" onClick={handleSavePreset}><Icon name="save"/> Salvar...</div>
                        </div>
                    </div>
                    <input type="file" ref={presetInputRef} style={{display: 'none'}} accept=".rtz,application/json" onChange={handleLoadPreset} />

                    <div style={{flexGrow: 1}}></div>
                    
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleConfirm} disabled={isInserting}>
                        {isInserting ? 'Adicionando...' : 'OK'}
                    </button>
                </div>
            </div>
        </div>
        {(isOpeningVignetteSelectorOpen || isClosingVignetteSelectorOpen) && (
             <FileSelectorModal 
                isOpen={true}
                onClose={() => {
                    setIsOpeningVignetteSelectorOpen(false);
                    setIsClosingVignetteSelectorOpen(false);
                }}
                libraryTree={vignetteLibraryTree}
                onSelectFile={(fileNode) => {
                    if (isOpeningVignetteSelectorOpen) {
                        updateConfig('openingVignettePath', fileNode.path);
                    } else {
                        updateConfig('closingVignettePath', fileNode.path);
                    }
                }}
            />
        )}
        </>
    );
};
