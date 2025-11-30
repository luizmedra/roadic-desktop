
import React, { useState, useRef, useEffect } from 'react';
import { FileNode, LibraryTree } from '../../types';
import { Icon } from '../Icon';

// Hook para janela arrastável
const useLocalDraggable = (initialX: number, initialY: number) => {
    const [position, setPosition] = useState({ x: initialX, y: initialY });
    const isDraggingRef = useRef(false);
    const offsetRef = useRef({ x: 0, y: 0 });

    const onMouseDown = (e: React.MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.closest('button') || target.closest('.close-button')) return;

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

interface FileSelectorNodeProps {
    node: FileNode;
    onSelectFile: (node: FileNode) => void;
}

const FileSelectorNode: React.FC<FileSelectorNodeProps> = ({ node, onSelectFile }) => {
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
    // Positioning logic: Align to the RIGHT side
    // Similar to FolderSelectorModal: window.innerWidth - 480
    const initialX = typeof window !== 'undefined' ? Math.max(100, window.innerWidth - 480) : 100;
    const { position, onMouseDown } = useLocalDraggable(initialX, 120);

    if (!isOpen) return null;

    const handleFileSelected = (node: FileNode) => {
        onSelectFile(node);
        onClose();
    };

    return (
        <div 
            className="modal-content floating-tool-window" 
            style={{
                position: 'fixed',
                top: `${position.y}px`,
                left: `${position.x}px`,
                width: '450px',
                height: '500px',
                zIndex: 1002, // Superior ao Gerador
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
                <h3>Selecionar Áudio</h3>
                <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
            </div>
            <div className="file-selector-body" style={{ flexGrow: 1, overflowY: 'auto', padding: '12px' }}>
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
                <div className="modal-footer" style={{ backgroundColor: 'var(--bg-secondary)', marginTop: 0 }}>
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
            </div>
        </div>
    );
};
