import React from 'react';
import { Icon } from '../Icon';
import { FOLDER_CATEGORIES } from '../../utils';

export const CategorySelectionModal = ({ isOpen, onClose, onSelectCategory }: { isOpen: boolean, onClose: () => void, onSelectCategory: (category: string) => void }) => {
    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Selecione a Categoria da Pasta</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="category-grid">
                    {FOLDER_CATEGORIES.map(category => (
                        <button key={category} className="category-button" onClick={() => onSelectCategory(category)}>
                            <Icon name="topic" />
                            <span>{category}</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};
