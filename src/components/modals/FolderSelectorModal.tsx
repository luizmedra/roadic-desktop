import React, { useState, useEffect, useMemo } from 'react';
import { FileNode, LibraryTree } from '../../types';
import { Icon } from '../Icon';

const FolderSelectorNode = ({ 
    node, 
    onToggle, 
    isSelected,
    allowMultiple,
    selectedPaths,
}: { 
    node: FileNode; 
    onToggle: (path: string, isSelected: boolean) => void;
    isSelected: boolean;
    allowMultiple: boolean;
    // FIX: Add selectedPaths to props to be available in recursive calls.
    selectedPaths: Set<string>;
}) => {
    const [isOpen, setIsOpen] = useState(false);

    if (node.type === 'file' || node.isOffline) {
        return null;
    }

    const handleSelect = (e: React.MouseEvent) => {
        e.stopPropagation();
        onToggle(node.path, !isSelected);
    };

    return (
        <li className="file-selector-item folder-item">
            <details open={isOpen} onToggle={(e) => setIsOpen((e.currentTarget as HTMLDetailsElement).open)}>
                <summary onClick={(e) => e.preventDefault()} style={{ display: 'flex', alignItems: 'center' }}>
                    <div 
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', flexGrow: 1, padding: '4px', borderRadius: '4px' }}
                        onClick={allowMultiple ? undefined : handleSelect}
                        className={!allowMultiple && isSelected ? 'category-button selected' : ''}
                    >
                         {allowMultiple && (
                            <input 
                                type="checkbox" 
                                checked={isSelected} 
                                onChange={() => onToggle(node.path, !isSelected)}
                                onClick={(e) => e.stopPropagation()}
                                style={{ marginRight: '8px', cursor: 'pointer', width: '16px', height: '16px' }}
                            />
                        )}
                        <Icon name={isOpen ? "folder_open" : "folder"} />
                        <span style={{ userSelect: 'none' }}>{node.name}</span>
                    </div>
                </summary>
                <ul>
                    {node.children && node.children.length > 0
                        ? node.children.map((child: FileNode) => (
                              <FolderSelectorNode 
                                key={child.path} 
                                node={child} 
                                onToggle={onToggle}
                                isSelected={selectedPaths.has(child.path)}
                                allowMultiple={allowMultiple}
                                // FIX: Pass selectedPaths down to the recursive call.
                                selectedPaths={selectedPaths}
                              />
                          ))
                        : <li className="empty-folder">Pasta vazia</li>
                    }
                </ul>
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
    onSelect: (selectedPaths: string[]) => void;
    allowMultiple: boolean;
    title: string;
    initialSelectedPaths?: string[];
    allowedCategories?: string[];
}) => {
    const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set(initialSelectedPaths));

    useEffect(() => {
        if(isOpen) {
            setSelectedPaths(new Set(initialSelectedPaths));
        }
    }, [initialSelectedPaths, isOpen]);
    
    const filteredTree = useMemo(() => {
        if (!allowedCategories || allowedCategories.length === 0) {
            return libraryTree;
        }
        const newTree: LibraryTree = {};
        for (const category of allowedCategories) {
            if (libraryTree[category]) {
                newTree[category] = libraryTree[category];
            }
        }
        return newTree;
    }, [libraryTree, allowedCategories]);

    const handleToggle = (path: string, shouldBeSelected: boolean) => {
        if (allowMultiple) {
            setSelectedPaths(prev => {
                const newSet = new Set(prev);
                if (shouldBeSelected) {
                    newSet.add(path);
                } else {
                    newSet.delete(path);
                }
                return newSet;
            });
        } else {
            setSelectedPaths(new Set([path]));
        }
    };
    
    const handleConfirm = () => {
        onSelect(Array.from(selectedPaths));
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{title}</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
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
                                                    ? content.map(node => <FolderSelectorNode key={node.path} node={node} onToggle={handleToggle} isSelected={selectedPaths.has(node.path)} allowMultiple={allowMultiple} selectedPaths={selectedPaths} />)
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
                                                                        {nodes.map(node => <FolderSelectorNode key={node.path} node={node} onToggle={handleToggle} isSelected={selectedPaths.has(node.path)} allowMultiple={allowMultiple} selectedPaths={selectedPaths} />)}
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
                        <p className="empty-folder-list">Nenhuma pasta na biblioteca.</p>
                    )}
                </div>
                 <div className="modal-footer">
                     <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                     <button className="btn-confirm" onClick={handleConfirm} disabled={selectedPaths.size === 0}>Confirmar</button>
                </div>
            </div>
        </div>
    );
};