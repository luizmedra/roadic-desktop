
import React, { useState } from 'react';
import { Icon } from '../Icon';

const APP_VERSION = "1.0.0"; // Versão Atual

export const AboutModal = ({
    isOpen,
    onClose,
}: {
    isOpen: boolean;
    onClose: () => void;
}) => {
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    if (!isOpen) return null;

    const handleOpenDocumentation = async () => {
        setErrorMsg(null);
        if (window.electron && window.electron.openDocumentation) {
            try {
                const result = await window.electron.openDocumentation();
                if (!result.success) {
                    setErrorMsg(result.error || "Erro ao abrir o arquivo.");
                }
            } catch (e) {
                setErrorMsg("Falha ao comunicar com o sistema.");
                console.error(e);
            }
        } else {
            // Fallback para versão web
            window.open('manual.pdf', '_blank');
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose} style={{ zIndex: 3000 }}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '450px', textAlign: 'center', zIndex: 3001 }}>
                <div className="modal-header" style={{ justifyContent: 'center', flexDirection: 'column', gap: '0', borderBottom: 'none', marginBottom: '0' }}>
                    <div style={{ 
                        width: '64px', 
                        height: '64px', 
                        borderRadius: '50%', 
                        background: 'linear-gradient(135deg, #3B82F6, #1B263B)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 16px auto',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
                    }}>
                         <Icon name="graphic_eq" style={{ fontSize: '32px', color: 'white' }} />
                    </div>
                    <h2 style={{ fontSize: '24px', margin: '0', color: 'var(--text-primary)' }}>ROADIC<span style={{ color: 'var(--accent-blue)' }}>STUDIO</span></h2>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginTop: '4px' }}>Automação de Rádio Profissional</p>
                </div>
                
                <div className="vignette-modal-body" style={{ alignItems: 'center', padding: '20px 0' }}>
                    <div style={{ 
                        backgroundColor: 'var(--bg-tertiary)', 
                        padding: '12px 24px', 
                        borderRadius: '20px', 
                        fontSize: '13px',
                        marginBottom: '24px',
                        border: '1px solid var(--border-color)'
                    }}>
                        Versão Atual: <strong>{APP_VERSION}</strong>
                    </div>

                    <button 
                        className="btn-primary" 
                        onClick={handleOpenDocumentation}
                        style={{ 
                            width: '100%', 
                            padding: '12px', 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center', 
                            gap: '8px',
                            backgroundColor: 'var(--bg-interactive)',
                            border: '1px solid var(--border-color)',
                            color: 'var(--text-primary)',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                        }}
                        onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--accent-blue)'}
                        onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-interactive)'}
                    >
                        <Icon name="menu_book" /> Abrir Documentação (PDF)
                    </button>
                    
                    {errorMsg && (
                        <p style={{ color: 'var(--accent-red)', fontSize: '12px', marginTop: '12px' }}>
                            <Icon name="error" style={{fontSize: '14px', verticalAlign:'middle'}}/> {errorMsg}
                        </p>
                    )}
                </div>

                <div className="modal-footer" style={{ justifyContent: 'center', borderTop: 'none', marginTop: '0', flexDirection: 'column', gap: '4px' }}>
                    <p style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>&copy; 2025 Roadic Studio. Todos os direitos reservados.</p>
                    <button className="btn-cancel" onClick={onClose} style={{ marginTop: '12px' }}>Fechar</button>
                </div>
            </div>
        </div>
    );
};
