
import React, { useState, useEffect } from 'react';
import { MusicTag } from '../../types';
import * as db from '../../db';
import { Icon } from '../Icon';

export const FileTagEditorModal = ({
    isOpen,
    onClose,
    filePath,
    fileName,
    onTagsUpdated,
}: {
    isOpen: boolean;
    onClose: () => void;
    filePath: string;
    fileName: string;
    onTagsUpdated: (path: string) => void;
}) => {
    const [allTags, setAllTags] = useState<MusicTag[]>([]);
    const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(new Set());
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (isOpen && filePath) {
            loadData();
        }
    }, [isOpen, filePath]);

    const loadData = async () => {
        setIsLoading(true);
        try {
            const [tags, fileTags] = await Promise.all([
                db.getAllMusicTags(),
                db.getFileTags(filePath)
            ]);
            setAllTags(tags);
            setSelectedTagIds(new Set(fileTags));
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
        try {
            await db.saveFileTags(filePath, Array.from(selectedTagIds));
            onTagsUpdated(filePath); // Trigger update in parent
            onClose();
        } catch (error) {
            console.error("Error saving file tags:", error);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
                <div className="modal-header">
                    <h3><Icon name="label" /> Editar Tags</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close" /></button>
                </div>
                
                <div className="vignette-modal-body">
                    <div style={{ paddingBottom: '12px', borderBottom: '1px solid var(--border-color)', marginBottom: '12px' }}>
                        <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Arquivo:</p>
                        <p style={{ fontWeight: 600, color: 'var(--text-primary)', wordBreak: 'break-all' }}>{fileName}</p>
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
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            padding: '8px 12px',
                                            borderRadius: '20px',
                                            border: `1px solid ${isSelected ? tag.color : 'var(--border-color)'}`,
                                            backgroundColor: isSelected ? `${tag.color}20` : 'var(--bg-primary)', // 20 hex = 12% opacity
                                            color: 'var(--text-primary)',
                                            cursor: 'pointer',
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
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleSave}>Salvar Alterações</button>
                </div>
            </div>
        </div>
    );
};
