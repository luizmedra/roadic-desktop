// src/components/modals/SubcategoryModal.tsx - VERSÃO CORRIGIDA E AJUSTADA

import React, { useState, useMemo } from 'react';
import { Icon } from '../Icon';

// --- NOVO: Lista de subcategorias padrão ---
const DEFAULT_SUBATEGORIES = [
    'Rock', 'Pop', 'Sertanejo', 'MPB', 'Eletrônica', 'Hip Hop', 
    'Samba', 'Pagode', 'Forró', 'Gospel', 'Clássica', 'Reggae'
];

export const SubcategoryModal = ({
    isOpen,
    onClose,
    existingSubcategories,
    onConfirm,
}: {
    isOpen: boolean;
    onClose: () => void;
    existingSubcategories: string[];
    onConfirm: (subcategory: string) => void;
}) => {
    const [searchTerm, setSearchTerm] = useState('');

    // --- ALTERADO: Lógica para combinar categorias padrão com as já existentes ---
    const allSubcategories = useMemo(() => {
        // Usa um Set para garantir que não haja categorias duplicadas
        const combined = new Set([...DEFAULT_SUBATEGORIES, ...existingSubcategories]);
        // Converte de volta para um array e ordena alfabeticamente
        return Array.from(combined).sort((a, b) => a.localeCompare(b));
    }, [existingSubcategories]);

    const filteredSubcategories = useMemo(() => {
        if (!searchTerm) {
            return allSubcategories;
        }
        return allSubcategories.filter(sub => 
            sub.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [searchTerm, allSubcategories]);

    const handleConfirm = (subcategory: string) => {
        const finalSubcategory = subcategory.trim();
        if (finalSubcategory) {
            onConfirm(finalSubcategory);
        }
    };

    const isNewSubcategory = searchTerm.trim() && !allSubcategories.some(s => s.toLowerCase() === searchTerm.trim().toLowerCase());

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Subcategoria de Música</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="vignette-modal-body">
                    <div className="form-group">
                        <label>Selecione uma existente ou digite para criar uma nova</label>
                        <div className="library-search">
                             <Icon name="search" className="search-icon" />
                             <input
                                type="text"
                                className="search-input"
                                // --- CORREÇÃO: Adicionado padding para não sobrepor a lupa ---
                                style={{ paddingLeft: '32px' }}
                                placeholder="Buscar ou criar subcategoria..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                autoFocus
                            />
                        </div>
                    </div>

                    <div className="vignette-folder-list">
                        {filteredSubcategories.length > 0 ? (
                            filteredSubcategories.map(sub => (
                                <div key={sub} className="folder-selector-item">
                                    <button className="category-button" style={{width: '100%'}} onClick={() => handleConfirm(sub)}>
                                        <Icon name="folder_special" />
                                        <span>{sub}</span>
                                    </button>
                                </div>
                            ))
                        ) : !isNewSubcategory ? (
                            <div className="empty-folder-list">Nenhuma subcategoria encontrada.</div>
                        ) : null}

                        {isNewSubcategory && (
                             <div className="folder-selector-item">
                                {/* --- CORREÇÃO: Cor do botão alterada de verde para o azul do tema --- */}
                                <button className="category-button btn-confirm" style={{width: '100%'}} onClick={() => handleConfirm(searchTerm)}>
                                    <Icon name="add" />
                                    <span>Criar nova categoria: "{searchTerm.trim()}"</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                </div>
            </div>
        </div>
    );
};