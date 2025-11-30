
import React, { useState, useMemo } from 'react';
import { FileNode, LibraryTree, MusicSubcategories, MusicTag } from '../types';
import { Icon } from './Icon';
import { normPath } from '../utils';

// FIX: Changed the component definition to React.FC to correctly handle the 'key' prop in lists.
interface FileSystemNodeProps {
    node: FileNode;
    onContextMenu: (e: React.MouseEvent, node: FileNode) => void;
    category: string;
    fileTagsMap?: Map<string, MusicTag[]>;
    onRequestPermission: (node: FileNode) => void;
}

const FileSystemNode: React.FC<FileSystemNodeProps> = ({ node, onContextMenu, category, fileTagsMap, onRequestPermission }) => {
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
        const tags = fileTagsMap?.get(normPath(node.path));
        
        return (
            <li className={`${itemClass} file-item`} draggable={!node.isOffline} onDragStart={handleDragStart} onContextMenu={(e) => onContextMenu(e, node)}>
                <Icon name={node.isOffline ? 'cloud_off' : 'audio_file'} />
                <span style={{ flex: 1, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{node.name}</span>
                {tags && tags.length > 0 && (
                    <div style={{ display: 'flex', gap: '3px', marginLeft: '4px', flexShrink: 0 }}>
                        {tags.map(tag => (
                            <span 
                                key={tag.id} 
                                style={{ 
                                    width: '8px', 
                                    height: '8px', 
                                    borderRadius: '50%', 
                                    backgroundColor: tag.color,
                                    display: 'inline-block'
                                }} 
                                title={tag.name}
                            ></span>
                        ))}
                    </div>
                )}
            </li>
        );
    }
    
    // Unified folder rendering logic for offline/online states
    const summaryContent = (
        <>
            <Icon name={node.isOffline ? "folder_off" : (isOpen ? "folder_open" : "folder")} />
            <span>{node.name} <span className="item-count">({node.children?.length ?? 0})</span></span>
        </>
    );

    return (
        <li className={`${itemClass} folder-item`}>
            <details open={isOpen} onToggle={(e) => setIsOpen((e.currentTarget as HTMLDetailsElement).open)}>
                <summary
                    draggable={!node.isOffline}
                    onDragStart={handleDragStart}
                    onContextMenu={(e) => onContextMenu(e, node)}
                    onClick={node.isOffline ? (e) => { e.preventDefault(); onRequestPermission(node); } : undefined}
                    style={node.isOffline ? { cursor: 'pointer' } : {}}
                    title={node.isOffline ? "Pasta indisponível. Clique para reconectar." : node.name}
                >
                    {summaryContent}
                </summary>
                
                {!node.isOffline && (
                    <ul>
                        {node.children && node.children.length > 0
                            ? node.children.map((childNode: FileNode) => <FileSystemNode key={childNode.path} node={childNode} onContextMenu={onContextMenu} category={category} fileTagsMap={fileTagsMap} onRequestPermission={onRequestPermission} />)
                            : <li className="empty-folder">Pasta vazia</li>
                        }
                    </ul>
                )}
            </details>
        </li>
    );
};

// NOVO: Componente para o estado de erro da biblioteca
const LibraryErrorState = ({ error, onClear }: { error: Error, onClear: () => void }) => (
    <div className="empty-placeholder" style={{ padding: '20px', backgroundColor: 'rgba(220, 38, 38, 0.1)', borderRadius: '8px', border: '1px solid var(--accent-red)' }}>
        <Icon name="error" className="placeholder-icon" style={{ color: 'var(--accent-red)' }}/>
        <p style={{ color: 'var(--text-primary)', fontSize: '15px' }}>Erro ao Carregar a Biblioteca</p>
        <span style={{ maxWidth: '280px', margin: '8px 0 16px', lineHeight: '1.5' }}>
            Os dados que guardam as suas pastas parecem estar corrompidos. Isto pode acontecer se a aplicação fechar inesperadamente.
        </span>
        <button className="btn-files" style={{backgroundColor: 'var(--accent-red)'}} onClick={onClear}>
            <Icon name="cleaning_services"/> Limpar Registos e Recomeçar
        </button>
         <span style={{ fontSize: '11px', marginTop: '12px', opacity: '0.7' }}>
            (As suas playlists, agendamentos e outras configurações não serão afetados)
        </span>
    </div>
);


export const Library = ({ 
    libraryTree, 
    onOpenCategorySelector,
    isLibraryConnected,
    onContextMenu,
    libraryLoadError,
    onClearLibraryHandles,
    fileTagsMap,
    onRequestPermission,
}: { 
    libraryTree: LibraryTree, 
    onOpenCategorySelector: () => void,
    isLibraryConnected: boolean,
    onContextMenu: (e: React.MouseEvent, node: FileNode) => void,
    libraryLoadError: Error | null;
    onClearLibraryHandles: () => void;
    fileTagsMap?: Map<string, MusicTag[]>;
    onRequestPermission: (node: FileNode) => void;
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
                     <button className="btn-files" aria-label="Adicionar Pasta" onClick={onOpenCategorySelector} disabled={!!libraryLoadError}>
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
                        disabled={!isLibraryConnected || !!libraryLoadError}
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
                {libraryLoadError ? (
                    <LibraryErrorState error={libraryLoadError} onClear={onClearLibraryHandles} />
                ) : isLibraryConnected && Object.keys(filteredLibraryTree).length > 0 ? (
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
                                            ? content.map((node) => <FileSystemNode key={node.path} node={node} onContextMenu={onContextMenu} category={category} fileTagsMap={fileTagsMap} onRequestPermission={onRequestPermission} />)
                                            : Object.entries(content)
                                                .sort(([catA], [catB]) => catA.localeCompare(catB))
                                                .map(([subcategory, nodes]) => (
                                                <li key={subcategory} className="library-subcategory">
                                                    <details open>
                                                        <summary><Icon name="folder_special" /> {subcategory}</summary>
                                                        <ul>
                                                            {nodes.map((node) => <FileSystemNode key={node.path} node={node} onContextMenu={onContextMenu} category={category} fileTagsMap={fileTagsMap} onRequestPermission={onRequestPermission} />)}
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
