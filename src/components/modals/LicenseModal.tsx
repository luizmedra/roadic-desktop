
import React, { useState } from 'react';
import { Icon } from '../Icon';
import * as db from '../../db';
import { LicenseData } from '../../types';

const generateHWID = () => {
    const navigatorInfo = window.navigator.userAgent + window.navigator.language + window.screen.colorDepth;
    let hash = 0;
    for (let i = 0; i < navigatorInfo.length; i++) {
        const char = navigatorInfo.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    const storedID = localStorage.getItem('roadic_hwid');
    if (storedID) return storedID;
    
    const newID = 'hwid-' + Math.abs(hash) + '-' + Date.now();
    localStorage.setItem('roadic_hwid', newID);
    return newID;
};

// Texto dos Termos de Uso (Simplificado para Software)
const TERMS_OF_USE = `TERMOS E CONDIÇÕES DE USO - ROADIC STUDIO

1. LICENÇA DE USO
Este software é licenciado, não vendido. Ao instalar e ativar este produto, você concorda que a licença é pessoal, intransferível (salvo autorização expressa) e vinculada ao hardware onde foi ativada inicialmente.

2. RESTRIÇÕES
É estritamente proibido:
- Realizar engenharia reversa, descompilar ou desmontar o software.
- Alugar, arrendar ou emprestar a licença para terceiros.
- Utilizar métodos fraudulentos para contornar o sistema de ativação.

3. ATUALIZAÇÕES
O Roadic Studio pode receber atualizações para correção de bugs ou melhorias. A licença "Full" garante acesso a atualizações dentro da mesma versão principal (v1.x).

4. RESPONSABILIDADE
O software é fornecido "como está". Os desenvolvedores não se responsabilizam por falhas de transmissão decorrentes de problemas na internet, hardware do usuário ou má configuração do sistema operacional.

5. SUPORTE
O suporte técnico é oferecido para dúvidas relacionadas ao funcionamento do software e não cobre consultoria técnica de áudio, configuração de servidores externos ou problemas no computador do usuário.

Ao clicar em "Concordo", você declara que leu e aceita estes termos.`;

export const LicenseModal = ({ 
    onLicenseValid 
}: { 
    onLicenseValid: (data: LicenseData) => void 
}) => {
    // Estados
    const [step, setStep] = useState<'terms' | 'activation'>('terms');
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    
    const [key, setKey] = useState('');
    const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'success'>('idle');
    const [errorMessage, setErrorMessage] = useState('');

    const handleValidate = async () => {
        if (!key.trim()) return;
        
        setStatus('loading');
        setErrorMessage('');

        try {
            const hwid = generateHWID();
            const formData = new FormData();
            formData.append('action', 'validate');
            formData.append('key', key.trim());
            formData.append('hwid', hwid);

            // Substitua pelo seu domínio real
            const response = await fetch('https://roadicstudio.com.br/api.php', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                throw new Error(`Erro de conexão: ${response.status}`);
            }

            const result = await response.json();

            if (result.status === 'success' && result.valid) {
                setStatus('success');
                const licenseData: LicenseData = {
                    key: key.trim(),
                    email: '', 
                    plan: result.plan || 'full',
                    hwid: hwid,
                    lastValidated: Date.now()
                };
                
                // Save locally
                await db.saveLicense(licenseData);
                
                // Notify App
                setTimeout(() => {
                    onLicenseValid(licenseData);
                }, 1000);
            } else {
                setStatus('error');
                setErrorMessage(result.message || 'Chave inválida.');
            }

        } catch (err) {
            setStatus('error');
            const msg = err instanceof Error ? err.message : 'Erro desconhecido';
            setErrorMessage(`Falha na validação: ${msg}`);
        }
    };

    // Renderização da Etapa 1: Termos de Uso
    if (step === 'terms') {
        return (
            <div className="modal-overlay" style={{ zIndex: 9999, backgroundColor: 'rgba(13, 27, 42, 0.98)' }}>
                <div className="modal-content" style={{ maxWidth: '600px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', maxHeight: '85vh' }}>
                    <div className="modal-header">
                        <h3 style={{fontSize: '18px'}}><Icon name="description" /> Termos de Uso e Licença</h3>
                    </div>
                    
                    <div style={{ 
                        flexGrow: 1, 
                        overflowY: 'auto', 
                        backgroundColor: 'rgba(0,0,0,0.2)', 
                        padding: '16px', 
                        borderRadius: '4px',
                        border: '1px solid var(--border-color)',
                        marginBottom: '16px',
                        fontSize: '13px',
                        lineHeight: '1.6',
                        whiteSpace: 'pre-wrap',
                        color: 'var(--text-secondary)',
                        textAlign: 'left'
                    }}>
                        {TERMS_OF_USE}
                    </div>

                    <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <input 
                            type="checkbox" 
                            id="accept-terms" 
                            checked={acceptedTerms} 
                            onChange={(e) => setAcceptedTerms(e.target.checked)}
                            style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                        />
                        <label htmlFor="accept-terms" style={{ cursor: 'pointer', fontSize: '14px', userSelect: 'none' }}>
                            Li, compreendi e concordo com os Termos de Uso.
                        </label>
                    </div>

                    <button 
                        className="btn-confirm" 
                        onClick={() => setStep('activation')} 
                        disabled={!acceptedTerms}
                        style={{ width: '100%', padding: '12px', fontSize: '14px' }}
                    >
                        Continuar para Ativação
                    </button>
                </div>
            </div>
        );
    }

    // Renderização da Etapa 2: Ativação (Código Anterior)
    return (
        <div className="modal-overlay" style={{ zIndex: 9999, backgroundColor: 'rgba(13, 27, 42, 0.98)' }}>
            <div className="modal-content" style={{ maxWidth: '450px', textAlign: 'center', border: '1px solid var(--accent-blue)' }}>
                
                {/* Botão Voltar (Discreto) */}
                <div style={{ position: 'absolute', top: '16px', left: '16px' }}>
                    <button onClick={() => setStep('terms')} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Icon name="arrow_back" /> Voltar
                    </button>
                </div>

                <div style={{ marginBottom: '20px', marginTop: '10px' }}>
                    <Icon name="lock" style={{ fontSize: '48px', color: 'var(--accent-blue)' }} />
                </div>
                <h2 style={{ marginBottom: '10px', color: 'var(--text-primary)' }}>Ativação Necessária</h2>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '24px', fontSize: '14px' }}>
                    Bem-vindo ao ROADIC Studio. Por favor, insira sua chave de licença para desbloquear o software.
                </p>

                <div className="form-group" style={{ textAlign: 'left', marginBottom: '16px' }}>
                    <label>Chave de Licença</label>
                    <input 
                        type="text" 
                        value={key} 
                        onChange={e => setKey(e.target.value)} 
                        placeholder="RD-XXXX-XXXX-XXXX-XXXX"
                        style={{ fontFamily: 'monospace', textAlign: 'center', letterSpacing: '1px', fontSize: '16px', padding: '12px' }}
                    />
                </div>

                {errorMessage && (
                    <div style={{ 
                        backgroundColor: 'rgba(220, 38, 38, 0.1)', 
                        color: 'var(--accent-red)', 
                        padding: '10px', 
                        borderRadius: '6px', 
                        marginBottom: '16px',
                        fontSize: '13px'
                    }}>
                        <Icon name="error" style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                        {errorMessage}
                    </div>
                )}

                <button 
                    className="btn-confirm" 
                    onClick={handleValidate} 
                    disabled={status === 'loading' || !key}
                    style={{ width: '100%', padding: '14px', fontSize: '16px' }}
                >
                    {status === 'loading' ? 'Validando...' : 'Ativar Software'}
                </button>
                
                {status === 'success' && (
                    <p style={{ color: 'var(--accent-green)', marginTop: '16px', fontWeight: 'bold' }}>
                        <Icon name="check_circle" /> Licença Ativada com Sucesso!
                    </p>
                )}
                
                <p style={{ marginTop: '20px', fontSize: '12px', color: 'var(--text-tertiary)' }}>
                    Precisa de ajuda? <a href="https://roadicstudio.com.br" target="_blank" style={{ color: 'var(--accent-blue)' }}>Contate o suporte</a>.
                </p>
            </div>
        </div>
    );
};
