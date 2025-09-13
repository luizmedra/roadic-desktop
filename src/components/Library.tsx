import React, { useState, useMemo } from 'react';
import { FileNode, LibraryTree, MusicSubcategories } from '../types';
import { Icon } from './Icon';

const FileSystemNode = ({ node, onContextMenu, category, subcategory, onRequestPermission }: { 
    node: FileNode, 
    onContextMenu: (e: React.MouseEvent, node: FileNode) => void,
    category: string,
    subcategory: string | null,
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
        if (subcategory) {
            e.dataTransfer.setData('application/x-roadic-src-subcategory', subcategory);
        }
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
                        ? node.children.map((childNode: any) => <FileSystemNode key={childNode.path} node={childNode} onContextMenu={onContextMenu} category={category} subcategory={subcategory} onRequestPermission={onRequestPermission} />)
                        : <li className="empty-folder">Pasta vazia</li>
                    }
                </ul>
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
    onMoveFolder, // --- NOVO: Prop para a função de mover pastas ---
}: { 
    libraryTree: LibraryTree, 
    onOpenCategorySelector: () => void,
    isLibraryConnected: boolean,
    onContextMenu: (e: React.MouseEvent, node: FileNode) => void,
    onRequestPermission: (node: FileNode) => void,
    onMoveFolder: (folderPath: string, newSubcategory: string) => void, // --- NOVO: Tipo da Prop ---
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    // --- NOVO: Estado para feedback visual ao arrastar ---
    const [dragOverSubcategory, setDragOverSubcategory] = useState<string | null>(null);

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
            const categoryData = libraryTree[category];
            if (category === 'Músicas') {
                const subcategories = categoryData as MusicSubcategories;
                const filteredSubcats: MusicSubcategories = {};
                let hasResults = false;
                for (const subcatName in subcategories) {
                    const filteredNodes = subcategories[subcatName].map(filterNode).filter(Boolean) as FileNode[];
                    if (filteredNodes.length > 0) {
                        filteredSubcats[subcatName] = filteredNodes;
                        hasResults = true;
                    }
                }
                if (hasResults) {
                    newTree[category] = filteredSubcats;
                }
            } else {
                const nodes = categoryData as FileNode[];
                const filteredNodes = nodes.map(filterNode).filter((n): n is FileNode => n !== null);
                if(filteredNodes.length > 0) {
                    newTree[category] = filteredNodes;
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
                            .map(([category, data]) => {
                            if (category === 'Músicas') {
                                const subcategories = data as MusicSubcategories;
                                return (
                                    <li key={category} className="library-category">
                                        <details open>
                                            <summary>
                                                <Icon name="music_note" className="category-icon" /> {category}
                                            </summary>
                                            <ul>
                                                {Object.keys(subcategories).length > 0 ? (
                                                    Object.entries(subcategories)
                                                        .sort(([subA], [subB]) => subA.localeCompare(subB))
                                                        .map(([subcatName, folders]) => (
                                                            <li key={subcatName} className="library-subcategory">
                                                                <details open>
                                                                    {/* --- ALTERAÇÕES AQUI --- */}
                                                                    <summary
                                                                        style={{
                                                                            color: 'var(--accent-yellow, #FFC107)',
                                                                            border: dragOverSubcategory === subcatName ? '2px dashed var(--accent-color)' : '2px dashed transparent',
                                                                            borderRadius: '4px',
                                                                            padding: '2px',
                                                                            margin: '-2px',
                                                                            transition: 'border 0.2s ease-in-out',
                                                                        }}
                                                                        onDragOver={(e) => e.preventDefault()}
                                                                        onDragEnter={() => setDragOverSubcategory(subcatName)}
                                                                        onDragLeave={() => setDragOverSubcategory(null)}
                                                                        onDrop={(e) => {
                                                                            e.preventDefault();
                                                                            setDragOverSubcategory(null);
                                                                            const nodeType = e.dataTransfer.getData('application/x-roadic-node-type');
                                                                            const sourceSubcategory = e.dataTransfer.getData('application/x-roadic-src-subcategory');
                                                                            
                                                                            if (nodeType === 'folder' && sourceSubcategory && sourceSubcategory !== subcatName) {
                                                                                const folderPath = e.dataTransfer.getData('application/x-roadic-node-path');
                                                                                onMoveFolder(folderPath, subcatName);
                                                                            }
                                                                        }}
                                                                    >
                                                                        <Icon name="folder_special" /> {subcatName}
                                                                    </summary>
                                                                    <ul>
                                                                        {folders.map(node => (
                                                                            <FileSystemNode key={node.path} node={node} onContextMenu={onContextMenu} category={category} subcategory={subcatName} onRequestPermission={onRequestPermission} />
                                                                        ))}
                                                                    </ul>
                                                                </details>
                                                            </li>
                                                        ))
                                                ) : (
                                                    <li className="empty-folder">Nenhuma subcategoria de música adicionada.</li>
                                                )}
                                            </ul>
                                        </details>
                                    </li>
                                );
                            } else {
                                const nodes = data as FileNode[];
                                return (
                                     <li key={category} className="library-category">
                                        <details open>
                                            <summary>
                                                <Icon name="topic" className="category-icon" /> {category}
                                            </summary>
                                            <ul>
                                                {nodes.map((node) => <FileSystemNode key={node.path} node={node} onContextMenu={onContextMenu} category={category} subcategory={null} onRequestPermission={onRequestPermission} />)}
                                            </ul>
                                        </details>
                                     </li>
                                );
                            }
                        })}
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
                                <span 
                                  style={{cursor: 'pointer'}} 
                                  onClick={onOpenCategorySelector}
                                >
                                  {isLibraryConnected ? 'A biblioteca não contém mídias.' : 'Clique em "Adicionar Pasta" para começar'}
                                </span>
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