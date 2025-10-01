// src/components/modals/FolderSelectorModal.tsx

import React, { useState, useMemo, useEffect } from 'react';
import { FileNode, LibraryTree } from '../../types';
import { Icon } from '../Icon';

// FIX: Define props with an interface to prevent TypeScript from incorrectly flagging the 'key' prop in lists.
interface FolderNodeProps {
    node: FileNode;
    onToggleSelect: (path: string) => void;
    selectedPaths: Set<string>;
    allowMultiple: boolean;
}

// Recursive component to render the folder tree
const FolderNode = ({
    node,
    onToggleSelect,
    selectedPaths,
    allowMultiple,
}: FolderNodeProps) => {
    const [isOpen, setIsOpen] = useState(true);

    if (node.type === 'file' || node.isOffline) {
        return null; // This modal only selects folders and online folders
    }
    
    // Check if any child is a folder to determine if it should be expandable
    const hasChildFolders = node.children?.some(child => child.type === 'folder');

    const handleSummaryClick = (e: React.MouseEvent) => {
        // Only toggle details if there are child folders to show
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
                            onClick={(e) => e.stopPropagation()} // Prevent details toggle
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
                                // --- ESTA ERA A LINHA COM O BUG ---
                                // A propriedade `allowMultiple` não estava sendo passada para os filhos.
                                // --- CORREÇÃO DEFINITIVA APLICADA AQUI ---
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

    useEffect(() => {
        if (isOpen) {
            setSelectedPaths(new Set(initialSelectedPaths));
        }
    }, [isOpen, initialSelectedPaths]);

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
                    // Handle MusicSubcategories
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
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="folder_open" /> {title}</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close" /></button>
                </div>
                <div className="file-selector-body">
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
                                                                <details open>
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
                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleConfirm} disabled={selectedPaths.size === 0}>
                        Confirmar
                    </button>
                </div>
            </div>
        </div>
    );
};