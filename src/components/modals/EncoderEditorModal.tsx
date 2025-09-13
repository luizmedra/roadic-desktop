import React, { useState } from 'react';
import { Encoder, ServerType } from '../../types';
import { Icon } from '../Icon';

export const EncoderEditorModal = ({ 
    onClose, 
    onSave, 
    existingEncoder,
    setConfirmation,
} : {
    onClose: () => void,
    onSave: (encoder: Encoder) => void,
    existingEncoder: Encoder | null,
    setConfirmation: (conf: any) => void,
}) => {
    const defaultEncoder: Encoder = {
        id: existingEncoder?.id || `enc_${Date.now()}`,
        name: 'Novo Codificador', enabled: true, status: 'inactive', statusMessage: 'Desativado',
        serverType: 'icecast2', address: '', port: 8000, mountOrSid: '/', password: '',
        codec: 'mp3', bitrate: 128, sampleRate: 44100, channels: 'stereo',
        stationName: '', stationDescription: '', stationGenre: '', stationUrl: ''
    };
    
    const [encoder, setEncoder] = useState<Encoder>(existingEncoder ? JSON.parse(JSON.stringify(existingEncoder)) : defaultEncoder);

    const handleUpdateField = (field: keyof Encoder, value: any) => {
        setEncoder(prev => ({...prev, [field]: value}));
    };
    
    const handleSave = () => {
        if (!encoder.name || !encoder.address || !encoder.port) {
            setConfirmation({
                title: "Campos Obrigatórios",
                message: "Por favor, preencha pelo menos o Nome, Endereço e Porta.",
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
            return;
        }
        onSave(encoder);
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content large-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="settings_ethernet"/> {existingEncoder ? 'Editar Codificador' : 'Assistente de Configuração de Codificador'}</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>

                <div className="wizard-container">
                     <div className="form-group">
                        <label>Nome do Codificador</label>
                        <input type="text" value={encoder.name} onChange={e => handleUpdateField('name', e.target.value)} />
                     </div>
                     <div className="form-row">
                         <div className="form-group">
                            <label>Tipo de Servidor</label>
                             <select value={encoder.serverType} onChange={e => handleUpdateField('serverType', e.target.value as ServerType)}>
                                 <option value="icecast2">Icecast 2</option>
                                 <option value="shoutcast1">SHOUTcast v1</option>
                                 <option value="shoutcast2">SHOUTcast v2</option>
                             </select>
                        </div>
                        <div className="form-group">
                            <label>Taxa de bits (kbps)</label>
                             <select value={encoder.bitrate} onChange={e => handleUpdateField('bitrate', parseInt(e.target.value))}>
                                 <option value={64}>64</option>
                                 <option value={96}>96</option>
                                 <option value={128}>128</option>
                                 <option value={192}>192</option>
                                 <option value={320}>320</option>
                             </select>
                        </div>
                     </div>
                     <div className="form-row">
                         <div className="form-group flex-3">
                            <label>Endereço do Servidor</label>
                            <input type="text" value={encoder.address} onChange={e => handleUpdateField('address', e.target.value)} placeholder="ex: stream.servidor.com" />
                         </div>
                         <div className="form-group flex-1">
                            <label>Porta</label>
                            <input type="number" value={encoder.port} onChange={e => handleUpdateField('port', parseInt(e.target.value))} />
                         </div>
                     </div>
                      <div className="form-row">
                         <div className="form-group flex-1">
                             <label>{encoder.serverType === 'shoutcast1' ? 'Senha' : 'Senha do Usuário "source"'}</label>
                            <input type="password" value={encoder.password} onChange={e => handleUpdateField('password', e.target.value)} />
                         </div>
                         <div className="form-group flex-1">
                            <label>{encoder.serverType === 'icecast2' ? 'Ponto de Montagem' : 'Stream ID'}</label>
                            <input type="text" value={encoder.mountOrSid} onChange={e => handleUpdateField('mountOrSid', e.target.value)} placeholder={encoder.serverType === 'icecast2' ? '/live' : '1'} />
                         </div>
                     </div>
                     <div className="form-group">
                        <label>Nome da Rádio</label>
                        <input type="text" value={encoder.stationName} onChange={e => handleUpdateField('stationName', e.target.value)} />
                     </div>

                </div>
                
                <div className="modal-footer">
                     <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                     <button className="btn-confirm" onClick={handleSave}>Salvar</button>
                </div>
            </div>
        </div>
    );
};