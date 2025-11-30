
import React, { useState, useEffect } from 'react';
import { Icon } from '../Icon';

export const InsertStreamModal = ({ isOpen, onClose, onInsert }: {
    isOpen: boolean;
    onClose: () => void;
    onInsert: (name: string, url: string, duration: number) => void;
}) => {
    const [name, setName] = useState('');
    const [url, setUrl] = useState('');
    const [duration, setDuration] = useState(0);

    useEffect(() => {
        if (isOpen) {
            setName('Rádio Ao Vivo');
            setUrl('');
            setDuration(0);
        }
    }, [isOpen]);

    const handleInsert = () => {
        if (name.trim() && url.trim()) {
            onInsert(name.trim(), url.trim(), duration);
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
                         <p className="form-hint">Suporta MP3, AAC, HLS (.m3u8)</p>
                    </div>
                    <div className="form-group">
                        <label htmlFor="streamDuration">Duração (Minutos)</label>
                        <input
                            id="streamDuration"
                            type="number"
                            min="0"
                            value={duration}
                            onChange={(e) => setDuration(parseInt(e.target.value) || 0)}
                        />
                        <p className="form-hint">0 para contínuo (até parar manualmente).</p>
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
