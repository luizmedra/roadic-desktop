import React, { useState } from 'react';
import { FileNode, LibraryTree, MusicSubcategories } from '../../types';
import { Icon } from '../Icon';

const FileSelectorNode = ({ node, onSelectFile }: { node: FileNode; onSelectFile: (node: FileNode) => void; }) => {
    const [isOpen, setIsOpen] = useState(false);

    if (node.type === 'file') {
        return (
            <li className="file-selector-item file-item" onClick={() => onSelectFile(node)}>
                <Icon name="audio_file" />
                <span>{node.name}</span>
            </li>
        );
    }

    return (
        <li className="file-selector-item folder-item">
            <details onToggle={(e) => setIsOpen((e.currentTarget as HTMLDetailsElement).open)}>
                <summary>
                    <Icon name={isOpen ? "folder_open" : "folder"} />
                    <span>{node.name}</span>
                </summary>
                <ul>
                    {node.children && node.children.length > 0
                        // FIX: Explicitly type 'child' to ensure correct type inference in recursive component.
                        ? node.children.map((child: FileNode) => <FileSelectorNode key={child.path} node={child} onSelectFile={onSelectFile} />)
                        : <li className="empty-folder">Pasta vazia</li>
                    }
                </ul>
            </details>
        </li>
    );
};

export const FileSelectorModal = ({ isOpen, onClose, libraryTree, onSelectFile }: {
    isOpen: boolean;
    onClose: () => void;
    libraryTree: LibraryTree;
    onSelectFile: (fileNode: FileNode) => void;
}) => {
    if (!isOpen) return null;

    const handleFileSelected = (node: FileNode) => {
        onSelectFile(node);
        onClose();
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Selecionar Áudio</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="file-selector-body">
                     {Object.keys(libraryTree).length > 0 ? (
                         <ul className="file-selector-list">
                            {Object.entries(libraryTree)
                                .sort(([catA], [catB]) => catA.localeCompare(catB))
                                .map(([category, content]) => (
                                     <li key={category} className="library-category">
                                         <details open>
                                            <summary className="category-summary">
                                                <Icon name="topic" className="category-icon" />
                                                <span>{category}</span>
                                            </summary>
                                            <ul>
                                                {/* FIX: Handle MusicSubcategories which is an object, not an array that can be mapped directly. */}
                                                {Array.isArray(content)
                                                    ? content.map(node => <FileSelectorNode key={node.path} node={node} onSelectFile={handleFileSelected} />)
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
                                                                        {nodes.map(node => <FileSelectorNode key={node.path} node={node} onSelectFile={handleFileSelected} />)}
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
                        <p className="empty-folder-list">Nenhum arquivo na biblioteca.</p>
                    )}
                </div>
                 <div className="modal-footer">
                     <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                </div>
            </div>
        </div>
    );
};
