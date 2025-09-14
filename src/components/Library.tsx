import React, { useState, useMemo } from 'react';
import { FileNode, LibraryTree } from '../types';
import { Icon } from './Icon';

const FileSystemNode = ({ node, onContextMenu, category, onRequestPermission }: { 
    node: FileNode, 
    onContextMenu: (e: React.MouseEvent, node: FileNode) => void,
    category: string,
    onRequestPermission: (node: FileNode) => void;
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const itemClass = `library-item ${node.isOffline ? 'offline-item' : ''}`;

    const handleDragStart = (e: React.DragEvent) => {
        if (node.isOffline) {
            e.preventDefault();
            return;
        }
        e.dataTransfer.setData('application/x-roadic-node-path', node.path);
        e.dataTransfer.setData('application/x-roadic-node-type', node.type);
        e.dataTransfer.setData('application/x-roadic-src-category', category);
    };

    if (node.type === 'file') {
        return (
            <li className={`${itemClass} file-item`} draggable={!node.isOffline} onDragStart={handleDragStart} onContextMenu={(e) => onContextMenu(e, node)}>
                <Icon name={node.isOffline ? 'cloud_off' : 'audio_file'} />
                <span>{node.name}</span>
            </li>
        );
    }

    if (node.isOffline) {
        return (
            <li className={`${itemClass} folder-item`}>
                <details>
                    <summary
                        onClick={(e) => { e.preventDefault(); onRequestPermission(node); }}
                        style={{ cursor: 'pointer' }}
                        title="Clique para solicitar permissão de acesso"
                    >
                        <Icon name="folder_off" />
                        <span>{node.name}</span>
                        <span style={{ marginLeft: 'auto', color: 'var(--text-tertiary)', fontSize: '11px', fontStyle: 'italic' }}>Acesso necessário</span>
                        <Icon name="lock_open" style={{ fontSize: '16px', marginLeft: '4px' }}/>
                    </summary>
                </details>
            </li>
        );
    }

    return (
        <li className={`${itemClass} folder-item`}>
            <details onToggle={(e) => setIsOpen((e.currentTarget as HTMLDetailsElement).open)}>
                <summary draggable={!node.isOffline} onDragStart={handleDragStart} onContextMenu={(e) => onContextMenu(e, node)}>
                    <Icon name={isOpen ? "folder_open" : "folder"} />
                    <span>{node.name} <span className="item-count">({node.children?.length ?? 0})</span></span>
                </summary>
                <ul>
                    {node.children && node.children.length > 0 
                        ? node.children.map((childNode: any) => <FileSystemNode key={childNode.path} node={childNode} onContextMenu={onContextMenu} category={category} onRequestPermission={onRequestPermission} />)
                        : <li className="empty-folder">Pasta vazia</li>
                    }
                </ul>
            </details>
        </li>
    );
};

export const Library = ({ 
    libraryTree, 
    onOpenCategorySelector, // <-- ALTERAÇÃO 1: Renomeado de onOpenLibraryManager
    isLibraryConnected,
    onContextMenu,
    onRequestPermission,
}: { 
    libraryTree: LibraryTree, 
    onOpenCategorySelector: () => void, // <-- ALTERAÇÃO 2: Renomeado e ajustado
    isLibraryConnected: boolean,
    onContextMenu: (e: React.MouseEvent, node: FileNode) => void,
    onRequestPermission: (node: FileNode) => void,
}) => {
    const [searchTerm, setSearchTerm] = useState('');

    const filteredLibraryTree = useMemo(() => {
        if (!searchTerm.trim()) {
            return libraryTree;
        }

        const lowercasedQuery = searchTerm.toLowerCase();
        const newTree: LibraryTree = {};

        const filterNode = (node: FileNode): FileNode | null => {
            if (node.name.toLowerCase().includes(lowercasedQuery)) {
                return node;
            }
            if (node.type === 'file') {
                return null;
            }
            if (node.children) {
                const filteredChildren = node.children.map(filterNode).filter((n): n is FileNode => n !== null);
                if (filteredChildren.length > 0) {
                    return { ...node, children: filteredChildren };
                }
            }
            return null;
        };
        
        for (const category in libraryTree) {
            const nodes = libraryTree[category];
            const filteredNodes = nodes.map(filterNode).filter((n): n is FileNode => n !== null);
            if(filteredNodes.length > 0) {
                newTree[category] = filteredNodes;
            }
        }
        
        return newTree;
    }, [libraryTree, searchTerm]);

    return (
        <aside className="panel library-panel">
            <div>
                <h2>Biblioteca</h2>
                <div className="library-actions">
                     {/* ALTERAÇÃO 3: Botão agora é para adicionar pasta e chama a nova função */}
                     <button className="btn-files" aria-label="Adicionar Pasta" onClick={onOpenCategorySelector}>
                        <Icon name="create_new_folder"/> Adicionar Pasta
                    </button>
                </div>
                 <div className="library-search">
                    <Icon name="search" className="search-icon" />
                    <input
                        type="text"
                        placeholder="Buscar na biblioteca..."
                        className="search-input"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        disabled={!isLibraryConnected}
                    />
                    {searchTerm && (
                        <button 
                            className="clear-search-btn" 
                            onClick={() => setSearchTerm('')}
                            aria-label="Limpar busca"
                        >
                            <Icon name="close" />
                        </button>
                    )}
                </div>
            </div>
            <div className="library-tree">
                {isLibraryConnected && Object.keys(filteredLibraryTree).length > 0 ? (
                     <ul>
                        {Object.entries(filteredLibraryTree)
                            .sort(([catA], [catB]) => catA.localeCompare(catB))
                            .map(([category, nodes]) => (
                             <li key={category} className="library-category">
                                <details open>
                                    <summary>
                                        <Icon name="topic" className="category-icon" /> {category}
                                    </summary>
                                    <ul>
                                        {nodes.map((node) => <FileSystemNode key={node.path} node={node} onContextMenu={onContextMenu} category={category} onRequestPermission={onRequestPermission} />)}
                                    </ul>
                                </details>
                             </li>
                        ))}
                     </ul>
                ) : (
                    <div className="empty-placeholder">
                        {searchTerm ? (
                            <>
                                <Icon name="search_off" className="placeholder-icon" />
                                <p>Nenhum resultado encontrado</p>
                                <span>Tente um termo de busca diferente.</span>
                            </>
                        ) : (
                            <>
                                <Icon name={isLibraryConnected ? "folder_off" : "link"} className="placeholder-icon" />
                                <p>{isLibraryConnected ? 'Biblioteca Vazia' : 'Nenhuma Biblioteca Conectada'}</p>
                                <span>{isLibraryConnected ? 'A biblioteca não contém mídias.' : 'Clique em "Adicionar Pasta" para começar'}</span>
                            </>
                        )}
                    </div>
                )}
            </div>
            <div className="library-footer">
                <Icon name="info" />
                <span>Arraste um item da biblioteca para a Playlist ou Cartwall.</span>
            </div>
        </aside>
    );
};