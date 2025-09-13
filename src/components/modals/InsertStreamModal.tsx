import React, { useState, useEffect } from 'react';
import { Icon } from '../Icon';

export const InsertStreamModal = ({ isOpen, onClose, onInsert }: {
    isOpen: boolean;
    onClose: () => void;
    onInsert: (name: string, url: string) => void;
}) => {
    const [name, setName] = useState('');
    const [url, setUrl] = useState('');

    useEffect(() => {
        if (isOpen) {
            setName('Rádio Ao Vivo');
            setUrl('');
        }
    }, [isOpen]);

    const handleInsert = () => {
        if (name.trim() && url.trim()) {
            onInsert(name.trim(), url.trim());
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="cast" /> Inserir Stream Ao Vivo na Playlist</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="vignette-modal-body">
                    <div className="form-group">
                        <label htmlFor="streamName">Nome para Exibição</label>
                        <input
                            id="streamName"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Ex: Rádio Cidade"
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="streamUrl">URL do Stream</label>
                        <input
                            id="streamUrl"
                            type="text"
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            placeholder="https://servidor.com/stream.mp3"
                        />
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleInsert} disabled={!name.trim() || !url.trim()}>Inserir</button>
                </div>
            </div>
        </div>
    );
};
