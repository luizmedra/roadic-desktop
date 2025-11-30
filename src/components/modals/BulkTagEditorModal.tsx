
import React, { useState, useEffect } from 'react';
import { MusicTag } from '../../types';
import * as db from '../../db';
import { Icon } from '../Icon';

export const BulkTagEditorModal = ({
    isOpen,
    onClose,
    targetFilesCount,
    targetPaths,
    onTagsUpdated,
}: {
    isOpen: boolean;
    onClose: () => void;
    targetFilesCount: number;
    targetPaths: string[];
    onTagsUpdated: () => void;
}) => {
    const [allTags, setAllTags] = useState<MusicTag[]>([]);
    const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(new Set());
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (isOpen) {
            loadData();
            setSelectedTagIds(new Set()); // Reset selection
        }
    }, [isOpen]);

    const loadData = async () => {
        setIsLoading(true);
        try {
            const tags = await db.getAllMusicTags();
            setAllTags(tags);
        } catch (error) {
            console.error("Error loading tags data:", error);
        } finally {
            setIsLoading(false);
        }
    };

    const toggleTag = (tagId: string) => {
        const newSet = new Set(selectedTagIds);
        if (newSet.has(tagId)) {
            newSet.delete(tagId);
        } else {
            newSet.add(tagId);
        }
        setSelectedTagIds(newSet);
    };

    const handleSave = async () => {
        if (selectedTagIds.size === 0) {
            onClose();
            return;
        }

        setIsSaving(true);
        try {
            await db.addTagsToPathBatch(targetPaths, Array.from(selectedTagIds));
            onTagsUpdated();
            onClose();
        } catch (error) {
            console.error("Error bulk saving file tags:", error);
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={!isSaving ? onClose : undefined}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '550px' }}>
                <div className="modal-header">
                    <h3><Icon name="library_add" /> Editar Tags em Massa</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar" disabled={isSaving}><Icon name="close" /></button>
                </div>
                
                <div className="vignette-modal-body">
                    <div style={{ paddingBottom: '12px', borderBottom: '1px solid var(--border-color)', marginBottom: '12px' }}>
                        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                            Aplicar tags aos arquivos da pasta selecionada:
                        </p>
                        <p style={{ fontWeight: 600, color: 'var(--accent-blue)', fontSize: '16px' }}>
                            {targetFilesCount} arquivos selecionados
                        </p>
                        <p style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '6px' }}>
                            As tags selecionadas abaixo serão <strong>adicionadas</strong> a todos os arquivos. Tags existentes nos arquivos serão mantidas.
                        </p>
                    </div>

                    {isLoading ? (
                        <div style={{ textAlign: 'center', padding: '20px' }}><div className="spinner"></div></div>
                    ) : allTags.length === 0 ? (
                        <div className="empty-placeholder">
                            <Icon name="label_off" className="placeholder-icon"/>
                            <p>Nenhuma Tag Criada</p>
                            <span>Crie tags no menu Utilitários &gt; Gerenciar Tags Musicais primeiro.</span>
                        </div>
                    ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '8px' }}>
                            {allTags.map(tag => {
                                const isSelected = selectedTagIds.has(tag.id);
                                return (
                                    <button
                                        key={tag.id}
                                        onClick={() => toggleTag(tag.id)}
                                        disabled={isSaving}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            padding: '8px 12px',
                                            borderRadius: '20px',
                                            border: `1px solid ${isSelected ? tag.color : 'var(--border-color)'}`,
                                            backgroundColor: isSelected ? `${tag.color}30` : 'var(--bg-primary)', 
                                            color: 'var(--text-primary)',
                                            cursor: isSaving ? 'not-allowed' : 'pointer',
                                            transition: 'all 0.2s'
                                        }}
                                    >
                                        <div style={{
                                            width: '12px',
                                            height: '12px',
                                            borderRadius: '50%',
                                            backgroundColor: tag.color,
                                            flexShrink: 0
                                        }}></div>
                                        <span style={{ fontSize: '13px', fontWeight: isSelected ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {tag.name}
                                        </span>
                                        {isSelected && <Icon name="check" style={{ fontSize: '14px', marginLeft: 'auto', color: tag.color }} />}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose} disabled={isSaving}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleSave} disabled={isSaving || selectedTagIds.size === 0}>
                        {isSaving ? 'Salvando...' : `Aplicar Tags (${selectedTagIds.size})`}
                    </button>
                </div>
            </div>
        </div>
    );
};
