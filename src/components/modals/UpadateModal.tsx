
import React from 'react';
import { Icon } from '../Icon';

export const UpdateModal = ({ 
    isOpen, 
    message, 
    progress, 
    onDownload, 
    onInstall, 
    onClose 
}: {
    isOpen: boolean;
    message: { type: string; text?: string };
    progress: { percent: number; bytesPerSecond: number; total: number; transferred: number } | null;
    onDownload: () => void;
    onInstall: () => void;
    onClose: () => void;
}) => {
    if (!isOpen) return null;

    const isAvailable = message.type === 'available';
    const isProgress = message.type === 'progress';
    const isDownloaded = message.type === 'downloaded';
    const isError = message.type === 'error';

    return (
        <div className="modal-overlay" style={{zIndex: 5000}}>
            <div className="modal-content" onClick={e => e.stopPropagation()} style={{maxWidth: '450px', textAlign: 'center'}}>
                <div className="modal-header" style={{justifyContent: 'center', borderBottom: 'none'}}>
                    <h3>
                        <Icon name="system_update" style={{color: 'var(--accent-blue)', fontSize: '28px', marginRight: '10px'}}/>
                        Atualização do Sistema
                    </h3>
                </div>
                
                <div className="vignette-modal-body" style={{padding: '10px 0 20px'}}>
                    <p style={{fontSize: '15px', color: 'var(--text-primary)', marginBottom: '10px'}}>
                        {message.text || (isProgress ? 'Baixando nova versão...' : '')}
                    </p>

                    {isProgress && progress && (
                        <div style={{width: '100%', backgroundColor: 'var(--bg-tertiary)', height: '10px', borderRadius: '5px', overflow: 'hidden', marginBottom: '8px'}}>
                            <div style={{width: `${progress.percent}%`, backgroundColor: 'var(--accent-blue)', height: '100%', transition: 'width 0.2s'}}></div>
                        </div>
                    )}
                    
                    {isProgress && progress && (
                        <span style={{fontSize: '12px', color: 'var(--text-tertiary)'}}>
                            {progress.percent.toFixed(1)}% - {(progress.bytesPerSecond / 1024 / 1024).toFixed(2)} MB/s
                        </span>
                    )}
                </div>

                <div className="modal-footer" style={{justifyContent: 'center'}}>
                    {isAvailable && (
                        <>
                            <button className="btn-cancel" onClick={onClose}>Lembrar Depois</button>
                            <button className="btn-confirm" onClick={onDownload}>Baixar Agora</button>
                        </>
                    )}
                    
                    {isDownloaded && (
                         <button className="btn-confirm" onClick={onInstall} style={{backgroundColor: 'var(--accent-green)'}}>
                            <Icon name="restart_alt"/> Reiniciar e Instalar
                        </button>
                    )}

                    {isError && (
                        <button className="btn-cancel" onClick={onClose}>Fechar</button>
                    )}
                    
                     {/* Hide close button during mandatory download if needed, but for now keep user in control */}
                     {isProgress && (
                        <button className="btn-cancel" onClick={onClose}>Minimizar (Download em 2º plano)</button>
                     )}
                </div>
            </div>
        </div>
    );
};
