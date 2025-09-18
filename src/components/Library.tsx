import React, { useState, useMemo } from 'react';
import { FileNode, LibraryTree, MusicSubcategories } from '../types';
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
    
    // Unified folder rendering logic for offline/online states
    const summaryContent = (
        <>
            <Icon name={node.isOffline ? "folder_off" : (isOpen ? "folder_open" : "folder")} />
            <span>{node.name} <span className="item-count">({node.children?.length ?? 0})</span></span>
            {node.isOffline && (
                <button 
                    className="btn-reconnect" 
                    onClick={(e) => {
                        e.stopPropagation(); // Prevent summary click
                        e.preventDefault();
                        onRequestPermission(node);
                    }}
                    title="Solicitar permissão de acesso"
                >
                    Reconectar <Icon name="link" />
                </button>
            )}
        </>
    );

    return (
        <li className={`${itemClass} folder-item`}>
            <details open={isOpen} onToggle={(e) => setIsOpen((e.currentTarget as HTMLDetailsElement).open)}>
                <summary
                    draggable={!node.isOffline}
                    onDragStart={handleDragStart}
                    onContextMenu={(e) => onContextMenu(e, node)}
                    onClick={node.isOffline ? (e) => e.preventDefault() : undefined}
                    style={node.isOffline ? { cursor: 'default' } : {}}
                    title={node.isOffline ? "Acesso negado. Clique em 'Reconectar' para solicitar permissão." : node.name}
                >
                    {summaryContent}
                </summary>
                
                {!node.isOffline && (
                    <ul>
                        {node.children && node.children.length > 0
                            ? node.children.map((childNode: FileNode) => <FileSystemNode key={childNode.path} node={childNode} onContextMenu={onContextMenu} category={category} onRequestPermission={onRequestPermission} />)
                            : <li className="empty-folder">Pasta vazia</li>
                        }
                    </ul>
                )}
            </details>
        </li>
    );
};

export const Library = ({ 
    libraryTree, 
    onOpenCategorySelector,
    isLibraryConnected,
    onContextMenu,
    onRequestPermission,
}: { 
    libraryTree: LibraryTree, 
    onOpenCategorySelector: () => void,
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
            const categoryContent = libraryTree[category];
            if (Array.isArray(categoryContent)) {
                const filteredNodes = categoryContent.map(filterNode).filter((n): n is FileNode => n !== null);
                if(filteredNodes.length > 0) {
                    newTree[category] = filteredNodes;
                }
            } else {
                const newSubcategories: MusicSubcategories = {};
                let hasContent = false;
                for (const subcategory in categoryContent) {
                    const subcategoryNodes = categoryContent[subcategory];
                    const filteredSubNodes = subcategoryNodes.map(filterNode).filter((n): n is FileNode => n !== null);
                    if (filteredSubNodes.length > 0) {
                        newSubcategories[subcategory] = filteredSubNodes;
                        hasContent = true;
                    }
                }
                if (hasContent) {
                    newTree[category] = newSubcategories;
                }
            }
        }
        
        return newTree;
    }, [libraryTree, searchTerm]);

    return (
        <aside className="panel library-panel">
            <div>
                <h2>Biblioteca</h2>
                <div className="library-actions">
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
                            .map(([category, content]) => (
                             <li key={category} className="library-category">
                                <details open>
                                    <summary>
                                        <Icon name="topic" className="category-icon" /> {category}
                                    </summary>
                                    <ul>
                                        {Array.isArray(content)
                                            ? content.map((node) => <FileSystemNode key={node.path} node={node} onContextMenu={onContextMenu} category={category} onRequestPermission={onRequestPermission} />)
                                            : Object.entries(content)
                                                .sort(([catA], [catB]) => catA.localeCompare(catB))
                                                .map(([subcategory, nodes]) => (
                                                <li key={subcategory} className="library-subcategory">
                                                    <details open>
                                                        <summary><Icon name="folder_special" /> {subcategory}</summary>
                                                        <ul>
                                                            {nodes.map((node) => <FileSystemNode key={node.path} node={node} onContextMenu={onContextMenu} category={category} onRequestPermission={onRequestPermission} />)}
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
