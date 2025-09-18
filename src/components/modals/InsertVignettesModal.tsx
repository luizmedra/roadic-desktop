import React, { useState } from 'react';
import { FileNode, LibraryTree } from '../../types';
import { VIGNETTE_CATEGORIES } from '../../utils';
import { Icon } from '../Icon';
import { ConfirmationModal } from './ConfirmationModal';

export const InsertVignettesModal = ({
    isOpen,
    onClose,
    onInsert,
    libraryTree,
}: {
    isOpen: boolean;
    onClose: () => void;
    onInsert: (vignetteFolder: FileNode, frequency: number) => void;
    libraryTree: LibraryTree;
}) => {
    const [frequency, setFrequency] = useState(3);
    const [selectedFolder, setSelectedFolder] = useState<FileNode | null>(null);
    const [confirmation, setConfirmation] = useState<{ message: string } | null>(null);

    const vignetteFolders = Object.entries(libraryTree)
        .filter(([category]) => VIGNETTE_CATEGORIES.includes(category))
        .flatMap(([, content]) => {
            const nodes = Array.isArray(content) ? content : Object.values(content).flat();
            return nodes.filter(node => node.type === 'folder');
        });

    if (!isOpen) return null;
    
    const handleInsert = () => {
        if (selectedFolder && frequency > 0) {
            onInsert(selectedFolder, frequency);
            onClose();
        } else {
            setConfirmation({ message: "Por favor, selecione uma pasta de vinhetas e defina uma frequência maior que zero." });
        }
    };

    return (
        <>
            <div className="modal-overlay" onClick={onClose}>
                <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                    <div className="modal-header">
                        <h3>Inserir Vinhetas na Playlist</h3>
                        <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                    </div>
                    <div className="vignette-modal-body">
                        <div className="form-group">
                            <label htmlFor="frequency">Inserir uma vinheta a cada:</label>
                            <input
                                id="frequency"
                                type="number"
                                value={frequency}
                                onChange={(e) => setFrequency(parseInt(e.target.value, 10) || 1)}
                                min="1"
                            />
                             <span>músicas</span>
                        </div>
                        <div className="form-group">
                             <label>Selecione a pasta de vinhetas:</label>
                             <div className="vignette-folder-list">
                             {vignetteFolders.length > 0 ? (
                                vignetteFolders.map(folder => (
                                    <button
                                        key={folder.path}
                                        className={`category-button ${selectedFolder?.path === folder.path ? 'selected' : ''}`}
                                        onClick={() => setSelectedFolder(folder)}
                                    >
                                        <Icon name="folder" />
                                        <span>{folder.name}</span>
                                    </button>
                                ))
                             ) : (
                                <p className="empty-folder-list">Nenhuma pasta de vinhetas carregada.</p>
                             )}
                             </div>
                        </div>
                    </div>
                    <div className="modal-footer">
                         <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                         <button className="btn-confirm" onClick={handleInsert} disabled={!selectedFolder}>Inserir</button>
                    </div>
                </div>
            </div>
            {confirmation && (
                 <ConfirmationModal
                    isOpen={!!confirmation}
                    title="Aviso"
                    message={confirmation.message}
                    onConfirm={() => setConfirmation(null)}
                    onCancel={() => setConfirmation(null)}
                    isAlert={true}
                 />
            )}
        </>
    );
};
