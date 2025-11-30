
import React, { useState, useEffect, useCallback } from 'react';
import { MusicTag } from '../../types';
import * as db from '../../db';
import { Icon } from '../Icon';

export const TagsManagerModal = ({
    isOpen,
    onClose,
}: {
    isOpen: boolean;
    onClose: () => void;
}) => {
    const [tags, setTags] = useState<MusicTag[]>([]);
    
    // State do Formulário
    const [tagName, setTagName] = useState('');
    const [tagColor, setTagColor] = useState('#3B82F6'); // Azul padrão
    const [editingTagId, setEditingTagId] = useState<string | null>(null);
    
    const [isLoading, setIsLoading] = useState(false);

    const fetchTags = useCallback(async () => {
        setIsLoading(true);
        try {
            const fetchedTags = await db.getAllMusicTags();
            setTags(fetchedTags);
        } catch (error) {
            console.error("Failed to fetch tags:", error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            fetchTags();
            resetForm();
        }
    }, [isOpen, fetchTags]);

    const resetForm = () => {
        setTagName('');
        setTagColor('#3B82F6');
        setEditingTagId(null);
    };

    const handleSaveTag = async () => {
        if (!tagName.trim()) return;

        const tagToSave: MusicTag = {
            id: editingTagId || `tag_${Date.now()}`,
            name: tagName.trim(),
            color: tagColor,
        };

        try {
            await db.saveMusicTag(tagToSave);
            resetForm();
            fetchTags();
        } catch (error) {
            console.error("Error saving tag:", error);
        }
    };

    const handleEditClick = (tag: MusicTag) => {
        setEditingTagId(tag.id);
        setTagName(tag.name);
        setTagColor(tag.color);
    };

    const handleDeleteTag = async (id: string) => {
        if (confirm('Tem certeza que deseja excluir esta tag? As músicas associadas a ela perderão essa etiqueta.')) {
            try {
                await db.deleteMusicTag(id);
                // Se estava editando a tag que foi excluída, reseta o form
                if (editingTagId === id) resetForm();
                fetchTags();
            } catch (error) {
                console.error("Error deleting tag:", error);
            }
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
                <div className="modal-header">
                    <h3><Icon name="label" /> Gerenciar Tags Musicais</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close" /></button>
                </div>
                
                <div className="vignette-modal-body">
                    {/* Área de Criação / Edição */}
                    <div className="options-section" style={{ backgroundColor: 'var(--bg-tertiary)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                            <h4 style={{ fontSize: '14px', margin: 0, color: 'var(--text-primary)' }}>
                                {editingTagId ? 'Editar Tag' : 'Nova Tag'}
                            </h4>
                            {editingTagId && (
                                <button 
                                    onClick={resetForm}
                                    style={{ background: 'none', border: 'none', fontSize: '11px', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                                >
                                    Cancelar Edição
                                </button>
                            )}
                        </div>
                        
                        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
                            <div className="form-group" style={{ flex: 1 }}>
                                <label style={{ fontSize: '12px' }}>Nome da Tag</label>
                                <input 
                                    type="text" 
                                    placeholder="Ex: Pop Nacional, Anos 80..." 
                                    value={tagName}
                                    onChange={(e) => setTagName(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSaveTag()}
                                />
                            </div>
                            <div className="form-group" style={{ width: '50px' }}>
                                <label style={{ fontSize: '12px' }}>Cor</label>
                                <input 
                                    type="color" 
                                    value={tagColor}
                                    onChange={(e) => setTagColor(e.target.value)}
                                    style={{ padding: '0', height: '38px', width: '100%', cursor: 'pointer', border: '1px solid var(--border-color)' }}
                                />
                            </div>
                            <button 
                                onClick={handleSaveTag}
                                disabled={!tagName.trim()}
                                style={{ 
                                    height: '38px', 
                                    minWidth: '40px',
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    justifyContent: 'center',
                                    backgroundColor: 'var(--accent-blue)',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: !tagName.trim() ? 'not-allowed' : 'pointer',
                                    opacity: !tagName.trim() ? 0.5 : 1
                                }}
                                title={editingTagId ? "Salvar Alterações" : "Adicionar Tag"}
                            >
                                <Icon name={editingTagId ? "check" : "add"} />
                            </button>
                        </div>
                    </div>

                    {/* Lista de Tags */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '300px', overflowY: 'auto' }}>
                        {isLoading ? (
                            <div style={{ textAlign: 'center', padding: '20px' }}><div className="spinner"></div></div>
                        ) : tags.length === 0 ? (
                            <p className="empty-folder-list">Nenhuma tag criada.</p>
                        ) : (
                            tags.map(tag => (
                                <div key={tag.id} style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    justifyContent: 'space-between',
                                    padding: '8px 12px',
                                    backgroundColor: editingTagId === tag.id ? 'var(--bg-interactive)' : 'var(--bg-primary)',
                                    borderRadius: '6px',
                                    border: `1px solid ${editingTagId === tag.id ? 'var(--accent-blue)' : 'var(--border-color)'}`
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        <span style={{ 
                                            display: 'inline-block', 
                                            width: '16px', 
                                            height: '16px', 
                                            borderRadius: '50%', 
                                            backgroundColor: tag.color,
                                            border: '1px solid rgba(255,255,255,0.2)'
                                        }}></span>
                                        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{tag.name}</span>
                                    </div>
                                    <div style={{ display: 'flex', gap: '4px' }}>
                                        <button 
                                            className="btn-edit" 
                                            onClick={() => handleEditClick(tag)}
                                            style={{ 
                                                background: 'none', 
                                                border: 'none', 
                                                color: 'var(--text-secondary)', 
                                                cursor: 'pointer',
                                                padding: '4px'
                                            }}
                                            title="Editar Tag"
                                        >
                                            <Icon name="edit" style={{ fontSize: '18px' }}/>
                                        </button>
                                        <button 
                                            className="btn-remove" 
                                            onClick={() => handleDeleteTag(tag.id)}
                                            style={{ 
                                                background: 'none', 
                                                border: 'none', 
                                                color: 'var(--text-secondary)', 
                                                cursor: 'pointer',
                                                padding: '4px'
                                            }}
                                            title="Excluir Tag"
                                        >
                                            <Icon name="delete" style={{ fontSize: '18px' }}/>
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                <div className="modal-footer">
                    <button className="btn-confirm" onClick={onClose}>Concluído</button>
                </div>
            </div>
        </div>
    );
};
