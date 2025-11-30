// src/components/modals/FolderSelectorModal.tsx

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { FileNode, LibraryTree } from '../../types';
import { Icon } from '../Icon';

// Hook para janela arrastável (local para evitar dependências circulares/complexas)
const useLocalDraggable = (initialX: number, initialY: number) => {
    const [position, setPosition] = useState({ x: initialX, y: initialY });
    const isDraggingRef = useRef(false);
    const offsetRef = useRef({ x: 0, y: 0 });

    const onMouseDown = (e: React.MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.closest('button') || target.closest('input') || target.closest('.close-button')) return;

        isDraggingRef.current = true;
        const rect = (e.currentTarget.closest('.floating-tool-window') as HTMLElement).getBoundingClientRect();
        offsetRef.current = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'move';
    };

    useEffect(() => {
        const onMouseMove = (e: MouseEvent) => {
            if (!isDraggingRef.current) return;
            e.preventDefault();
            setPosition({
                x: e.clientX - offsetRef.current.x,
                y: e.clientY - offsetRef.current.y,
            });
        };

        const onMouseUp = () => {
            isDraggingRef.current = false;
            document.body.style.userSelect = '';
            document.body.style.cursor = '';
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);

        return () => {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };
    }, []);

    return { position, onMouseDown };
};

interface FolderNodeProps {
    node: FileNode;
    onToggleSelect: (path: string) => void;
    selectedPaths: Set<string>;
    allowMultiple: boolean;
}

const FolderNode: React.FC<FolderNodeProps> = ({
    node,
    onToggleSelect,
    selectedPaths,
    allowMultiple,
}) => {
    const [isOpen, setIsOpen] = useState(false);

    if (node.type === 'file' || node.isOffline) {
        return null;
    }
    
    const hasChildFolders = node.children?.some(child => child.type === 'folder');

    const handleSummaryClick = (e: React.MouseEvent) => {
        if (!hasChildFolders) {
            e.preventDefault();
        }
    };
    
    return (
        <li className="folder-selector-item">
            <details open={isOpen} onToggle={(e) => setIsOpen((e.currentTarget as HTMLDetailsElement).open)}>
                <summary onClick={handleSummaryClick}>
                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', width: '100%' }}>
                        <input
                            type={allowMultiple ? "checkbox" : "radio"}
                            name="folder-selector"
                            checked={selectedPaths.has(node.path)}
                            onChange={() => onToggleSelect(node.path)}
                            onClick={(e) => e.stopPropagation()} 
                            style={{ marginRight: '10px' }}
                        />
                        <Icon name={isOpen && hasChildFolders ? "folder_open" : "folder"} />
                        <span style={{ marginLeft: '8px' }}>{node.name}</span>
                    </label>
                </summary>
                {hasChildFolders && (
                    <ul>
                        {node.children && node.children.map((child: FileNode) => (
                           <FolderNode
                                key={child.path}
                                node={child}
                                onToggleSelect={onToggleSelect}
                                selectedPaths={selectedPaths}
                                allowMultiple={allowMultiple}
                            />
                        ))}
                    </ul>
                )}
            </details>
        </li>
    );
};

export const FolderSelectorModal = ({
    isOpen,
    onClose,
    libraryTree,
    onSelect,
    allowMultiple,
    title,
    initialSelectedPaths = [],
    allowedCategories,
}: {
    isOpen: boolean;
    onClose: () => void;
    libraryTree: LibraryTree;
    onSelect: (folderPaths: string[]) => void;
    allowMultiple: boolean;
    title: string;
    initialSelectedPaths?: string[];
    allowedCategories: string[];
}) => {
    const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set(initialSelectedPaths));
    
    // Positioning logic: Align to the RIGHT side, slightly offset from the Generator
    const initialX = typeof window !== 'undefined' ? Math.max(100, window.innerWidth - 480) : 100;
    const { position, onMouseDown } = useLocalDraggable(initialX, 120);

    useEffect(() => {
        if (isOpen) {
            // CORREÇÃO: Só atualiza o estado inicial quando o modal ABRE.
            // Isso previne que re-renderizações do componente pai (que podem passar um novo array [])
            // limpem a seleção do usuário enquanto ele ainda está escolhendo.
            setSelectedPaths(new Set(initialSelectedPaths));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]); 

    const handleToggleSelect = (path: string) => {
        if (allowMultiple) {
            const newSelected = new Set(selectedPaths);
            if (newSelected.has(path)) {
                newSelected.delete(path);
            } else {
                newSelected.add(path);
            }
            setSelectedPaths(newSelected);
        } else {
            // Modo de seleção única (Vinhetas): Substitui completamente a seleção anterior
            setSelectedPaths(new Set([path]));
        }
    };

    const handleConfirm = () => {
        onSelect(Array.from(selectedPaths));
        onClose();
    };
    
    const filteredTree = useMemo(() => {
        const newTree: LibraryTree = {};
        for(const category of allowedCategories) {
            if(libraryTree[category]) {
                const categoryContent = libraryTree[category];
                if (Array.isArray(categoryContent)) {
                    newTree[category] = categoryContent.filter(node => node.type === 'folder');
                } else {
                    const filteredSubcategories: { [key: string]: FileNode[] } = {};
                    for (const subcategory in categoryContent) {
                        const folders = categoryContent[subcategory].filter(node => node.type === 'folder');
                        if (folders.length > 0) {
                            filteredSubcategories[subcategory] = folders;
                        }
                    }
                    if (Object.keys(filteredSubcategories).length > 0) {
                        newTree[category] = filteredSubcategories;
                    }
                }
            }
        }
        return newTree;
    }, [libraryTree, allowedCategories]);

    if (!isOpen) return null;

    return (
        <div 
            className="modal-content floating-tool-window" 
            style={{
                position: 'fixed',
                top: `${position.y}px`,
                left: `${position.x}px`,
                width: '450px',
                height: '500px',
                zIndex: 1002, // Superior ao Gerador (1000) e Co-pilot (1001)
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 15px 40px rgba(0,0,0,0.6)'
            }}
            onClick={(e) => e.stopPropagation()}
        >
            <div 
                className="modal-header" 
                onMouseDown={onMouseDown}
                style={{ cursor: 'move', userSelect: 'none', backgroundColor: 'var(--bg-tertiary)' }}
            >
                <h3><Icon name="folder_open" /> {title}</h3>
                <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close" /></button>
            </div>
            <div className="file-selector-body" style={{ flexGrow: 1, overflowY: 'auto', padding: '12px' }}>
                {Object.keys(filteredTree).length > 0 ? (
                    <ul className="file-selector-list">
                            {Object.entries(filteredTree)
                            .sort(([catA], [catB]) => catA.localeCompare(catB))
                            .map(([category, content]) => (
                                    <li key={category} className="library-category">
                                        <details open>
                                        <summary className="category-summary">
                                            <Icon name="topic" className="category-icon" />
                                            <span>{category}</span>
                                        </summary>
                                        <ul>
                                            {Array.isArray(content)
                                                ? content.map(node => (
                                                    <FolderNode
                                                        key={node.path}
                                                        node={node}
                                                        onToggleSelect={handleToggleSelect}
                                                        selectedPaths={selectedPaths}
                                                        allowMultiple={allowMultiple}
                                                    />
                                                    ))
                                                : Object.entries(content)
                                                    .sort(([subA], [subB]) => subA.localeCompare(subB))
                                                    .map(([subcategory, nodes]) => (
                                                        <li key={subcategory} className="file-selector-item folder-item">
                                                            <details>
                                                                <summary>
                                                                    <Icon name="folder_special" />
                                                                    <span>{subcategory}</span>
                                                                </summary>
                                                                <ul>
                                                                    {nodes.map(node => (
                                                                        <FolderNode
                                                                            key={node.path}
                                                                            node={node}
                                                                            onToggleSelect={handleToggleSelect}
                                                                            selectedPaths={selectedPaths}
                                                                            allowMultiple={allowMultiple}
                                                                        />
                                                                    ))}
                                                                </ul>
                                                            </details>
                                                        </li>
                                                    ))
                                            }
                                        </ul>
                                        </details>
                                    </li>
                            ))}
                    </ul>
                ) : (
                    <p className="empty-folder-list">Nenhuma pasta disponível nas categorias permitidas.</p>
                )}
            </div>
            <div className="modal-footer" style={{ backgroundColor: 'var(--bg-secondary)', marginTop: 0 }}>
                <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                <button className="btn-confirm" onClick={handleConfirm} disabled={selectedPaths.size === 0}>
                    Confirmar
                </button>
            </div>
        </div>
    );
};