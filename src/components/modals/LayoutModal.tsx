import React from 'react';
import { LayoutMode } from '../../types';
import { Icon } from '../Icon';

const layoutOptions: { id: LayoutMode; name: string; description: string; diagram: React.ReactNode }[] = [
    {
        id: 'default',
        name: 'Padrão',
        description: 'Visão equilibrada de todos os painéis.',
        diagram: (
            <div className="layout-diagram" style={{ display: 'flex' }}>
                <div className="panel-repr panel-lib" style={{ flex: '0 0 32%' }}></div>
                <div className="panel-repr panel-cen" style={{ flex: '1 1 auto' }}></div>
                <div className="panel-repr panel-car" style={{ flex: '0 0 34%' }}></div>
            </div>
        )
    },
    {
        id: 'live-focus',
        name: 'Foco Ao Vivo',
        description: 'Cartwall em destaque à esquerda.',
        diagram: (
            <div className="layout-diagram" style={{ display: 'flex' }}>
                <div className="panel-repr panel-car" style={{ flex: '0 0 34%' }}></div>
                <div className="panel-repr panel-cen" style={{ flex: '1 1 auto' }}></div>
                <div className="panel-repr panel-lib" style={{ flex: '0 0 32%' }}></div>
            </div>
        )
    },
    {
        id: 'playlist-focus',
        name: 'Foco na Playlist',
        description: 'Playlist maximizada no centro.',
        diagram: (
             <div className="layout-diagram" style={{ display: 'flex' }}>
                <div className="panel-repr panel-cen" style={{ flex: '1 1 auto' }}></div>
                <div className="panel-repr panel-lib" style={{ flex: '0 0 28%' }}></div>
                <div className="panel-repr panel-car" style={{ flex: '0 0 28%' }}></div>
            </div>
        )
    },
    {
        id: 'minimal-playlist',
        name: 'Minimalista (Playlist)',
        description: 'Apenas Playlist e Cartwall visíveis.',
        diagram: (
             <div className="layout-diagram" style={{ display: 'flex' }}>
                <div className="panel-repr panel-cen" style={{ flex: '1 1 auto' }}></div>
                <div className="panel-repr panel-car" style={{ flex: '0 0 34%' }}></div>
            </div>
        )
    },
     {
        id: 'minimal-library',
        name: 'Minimalista (Biblioteca)',
        description: 'Apenas Biblioteca e Playlist visíveis.',
        diagram: (
             <div className="layout-diagram" style={{ display: 'flex' }}>
                <div className="panel-repr panel-lib" style={{ flex: '0 0 32%' }}></div>
                <div className="panel-repr panel-cen" style={{ flex: '1 1 auto' }}></div>
            </div>
        )
    }
];

export const LayoutModal = ({
    isOpen,
    onClose,
    currentLayout,
    onSelectLayout,
}: {
    isOpen: boolean;
    onClose: () => void;
    currentLayout: LayoutMode;
    onSelectLayout: (layout: LayoutMode) => void;
}) => {
    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content large-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="space_dashboard"/> Selecionar Layout da Interface</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="layout-modal-body">
                    {layoutOptions.map(option => (
                        <div 
                            key={option.id}
                            className={`layout-option ${currentLayout === option.id ? 'active' : ''}`}
                            onClick={() => onSelectLayout(option.id)}
                        >
                            {option.diagram}
                            <div className="layout-info">
                                <h4>{option.name}</h4>
                                <p>{option.description}</p>
                            </div>
                        </div>
                    ))}
                </div>
                <div className="modal-footer">
                    <button className="btn-confirm" onClick={onClose}>Fechar</button>
                </div>
            </div>
        </div>
    );
};
