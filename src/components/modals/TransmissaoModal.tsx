import React, { useState, useRef, useEffect } from 'react';
// IMPORTAÇÃO DA BIBLIOTECA DE CODIFICAÇÃO E SEUS TIPOS
import { Mp3Encoder } from 'lamejs';
import { Encoder } from '../../types';
import { Icon } from '../Icon';
import { VUMeter } from './VUMeter';
import { EncoderEditorModal } from './EncoderEditorModal';

// O WebWorker é uma técnica avançada para não travar a interface.
// Por simplicidade, faremos sem ele primeiro. Se houver problemas de performance, é o próximo passo.

export const TransmissaoModal = ({ 
    isOpen, 
    onClose, 
    encoders, 
    setEncoders,
    analyserNode,
    setConfirmation,
} : { 
    isOpen: boolean; 
    onClose: () => void; 
    encoders: Encoder[];
    setEncoders: React.Dispatch<React.SetStateAction<Encoder[]>>;
    analyserNode: AnalyserNode | null;
    setConfirmation: (conf: any) => void;
}) => {
    const [isBroadcasting, setIsBroadcasting] = useState(false);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingEncoder, setEditingEncoder] = useState<Encoder | null>(null);
    const [selectedEncoderId, setSelectedEncoderId] = useState<string | null>(null);

    // --- NOVAS REFS PARA GERENCIAR O PROCESSO DE STREAMING ---
    const webSocketRef = useRef<WebSocket | null>(null);
    const scriptProcessorNodeRef = useRef<ScriptProcessorNode | null>(null);
    const mp3EncoderRef = useRef<Mp3Encoder | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);

    // --- LÓGICA DE LIMPEZA QUANDO O MODAL É FECHADO ---
    useEffect(() => {
        return () => {
            // Garante que a transmissão pare se o modal for fechado
            if (isBroadcasting) {
                handleToggleBroadcast(false);
            }
        };
    }, [isBroadcasting]);


    // ==================================================================
    // AQUI ESTÁ O NOVO "MOTOR" DA TRANSMISSÃO - FUNÇÃO ATUALIZADA
    // ==================================================================
    const handleToggleBroadcast = (activate: boolean) => {
        if (activate) {
            // --- INICIANDO A TRANSMISSÃO ---
            if (!analyserNode) {
                setConfirmation({ title: "Erro", message: "A fonte de áudio não está disponível.", isAlert: true, onConfirm: () => setConfirmation(null) });
                return;
            }
            const activeEncoder = encoders.find(e => e.enabled);
            if (!activeEncoder) {
                setConfirmation({ title: "Nenhum Codificador", message: "Nenhum codificador está ativado para a transmissão.", isAlert: true, onConfirm: () => setConfirmation(null) });
                return;
            }
            
            setIsBroadcasting(true);
            setEncoders(prev => prev.map(enc => enc.id === activeEncoder.id ? { ...enc, status: 'connecting', statusMessage: 'Conectando...' } : enc));

            // 1. INICIALIZAR O CODIFICADOR MP3
            const sampleRate = analyserNode.context.sampleRate;
            mp3EncoderRef.current = new Mp3Encoder(1, sampleRate, activeEncoder.bitrate);
            audioContextRef.current = analyserNode.context as AudioContext;

            // 2. CONECTAR AO SERVIDOR VIA WEBSOCKET (LEIA A NOTA SOBRE O PROXY ABAIXO)
            // IMPORTANTE: Você precisará de um servidor proxy para isso funcionar.
            const proxyUrl = `ws://localhost:8080/`; // URL DO SEU SERVIDOR PROXY
            webSocketRef.current = new WebSocket(proxyUrl);
            webSocketRef.current.binaryType = 'arraybuffer';

            webSocketRef.current.onopen = () => {
                console.log("WebSocket conectado ao proxy. Enviando cabeçalhos para o Icecast...");
                // Envia os dados do encoder para o proxy, que os usará para montar o header do Icecast
                const headers = {
                    serverType: activeEncoder.serverType,
                    address: activeEncoder.address,
                    port: activeEncoder.port,
                    mountOrSid: activeEncoder.mountOrSid,
                    password: activeEncoder.password,
                    bitrate: activeEncoder.bitrate,
                    sampleRate: sampleRate,
                    stationName: activeEncoder.stationName || 'Minha Webradio',
                    stationGenre: activeEncoder.stationGenre || 'Variado',
                    stationUrl: activeEncoder.stationUrl || 'https://minhawebradio.com',
                };
                webSocketRef.current?.send(JSON.stringify({ type: 'headers', data: headers }));
                
                setEncoders(prev => prev.map(enc => enc.id === activeEncoder.id ? { ...enc, status: 'active', statusMessage: 'Ativo' } : enc));
                
                // 3. CAPTURAR O ÁUDIO
                // Usamos ScriptProcessorNode para pegar os bytes de áudio puros
                const bufferSize = 4096; // Tamanho do buffer de áudio
                scriptProcessorNodeRef.current = audioContextRef.current.createScriptProcessor(bufferSize, 1, 1);
                
                scriptProcessorNodeRef.current.onaudioprocess = (e) => {
                    const inputBuffer = e.inputBuffer.getChannelData(0);
                    
                    // Converte para o formato que o LAME espera (16-bit integer)
                    const samples = new Int16Array(inputBuffer.length);
                    for (let i = 0; i < inputBuffer.length; i++) {
                        samples[i] = inputBuffer[i] * 32767;
                    }

                    // 4. CODIFICAR PARA MP3 E ENVIAR
                    const mp3buf = mp3EncoderRef.current?.encodeBuffer(samples);
                    if (mp3buf && mp3buf.length > 0) {
                        webSocketRef.current?.send(mp3buf.buffer);
                    }
                };
                
                analyserNode.connect(scriptProcessorNodeRef.current);
                scriptProcessorNodeRef.current.connect(audioContextRef.current.destination); // Garante que o áudio continue tocando
            };

            webSocketRef.current.onerror = (error) => {
                console.error("WebSocket Error:", error);
                setEncoders(prev => prev.map(enc => enc.id === activeEncoder.id ? { ...enc, status: 'error', statusMessage: 'Erro de Conexão' } : enc));
                handleToggleBroadcast(false); // Desativa em caso de erro
            };

            webSocketRef.current.onclose = () => {
                console.log("WebSocket desconectado.");
                if (isBroadcasting) { // Se fechou inesperadamente
                    handleToggleBroadcast(false);
                }
            };

        } else {
            // --- PARANDO A TRANSMISSÃO ---
            setIsBroadcasting(false);

            // Desconecta o nó de processamento de áudio
            if (scriptProcessorNodeRef.current && audioContextRef.current) {
                scriptProcessorNodeRef.current.disconnect();
                scriptProcessorNodeRef.current.onaudioprocess = null;
                scriptProcessorNodeRef.current = null;
            }

            // Fecha a conexão WebSocket
            if (webSocketRef.current) {
                if (webSocketRef.current.readyState === WebSocket.OPEN) {
                    // Finaliza o encoder LAME e envia os últimos bytes
                    const finalMp3buf = mp3EncoderRef.current?.flush();
                    if (finalMp3buf && finalMp3buf.length > 0) {
                        webSocketRef.current.send(finalMp3buf.buffer);
                    }
                }
                webSocketRef.current.close();
                webSocketRef.current = null;
            }

            mp3EncoderRef.current = null;
            setEncoders(prev => prev.map(enc => ({ ...enc, status: 'inactive', statusMessage: 'Desativado' })));
        }
    };
    // ==================================================================
    // FIM DA FUNÇÃO ATUALIZADA
    // ==================================================================


    const handleSaveEncoder = (encoder: Encoder) => {
        setEncoders(prev => {
            const existing = prev.find(e => e.id === encoder.id);
            if (existing) {
                return prev.map(e => e.id === encoder.id ? encoder : e);
            }
            return [...prev, encoder];
        });
        setIsEditorOpen(false);
        setEditingEncoder(null);
    };

    const handleAddEncoder = () => {
        setEditingEncoder(null);
        setIsEditorOpen(true);
    };

    const handleEditEncoder = () => {
        if (!selectedEncoderId) return;
        const encoderToEdit = encoders.find(e => e.id === selectedEncoderId);
        if (encoderToEdit) {
            setEditingEncoder(encoderToEdit);
            setIsEditorOpen(true);
        }
    };
    
    const handleDeleteEncoder = () => {
        if (!selectedEncoderId) return;
        setConfirmation({
            title: "Confirmar Remoção",
            message: "Tem certeza que deseja remover este codificador?",
            onConfirm: () => {
                setEncoders(prev => prev.filter(e => e.id !== selectedEncoderId));
                setSelectedEncoderId(null);
                setConfirmation(null);
            },
            confirmButtonClass: 'btn-confirm-delete'
        });
    };
    
    const toggleEncoderEnabled = (id: string, enabled: boolean) => {
        // Garante que apenas um encoder pode estar ativo
        setEncoders(prev => prev.map(enc => ({
            ...enc,
            enabled: enc.id === id ? enabled : false
        })));
    }

    if (!isOpen) return null;

    return (
        <>
            <div className="modal-overlay" onClick={onClose}>
                <div className="modal-content transmissao-modal" onClick={(e) => e.stopPropagation()}>
                    <div className="modal-header">
                        <h3><Icon name="podcasts"/> Configurações de Transmissão</h3>
                        <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                    </div>
                    
                    <div className="transmissao-body">
                         <div className="transmissao-master-control">
                            <label className="checkbox-label">
                                <input type="checkbox" checked={isBroadcasting} onChange={e => handleToggleBroadcast(e.target.checked)} /> Ativar Transmissão
                            </label>
                        </div>
                        
                        <div className="encoder-list-container">
                             <div className="encoder-list-header">
                                <span>VU / Status</span>
                                <span>Ativado</span>
                                <span>Nome do Codificador</span>
                                <span>Endereço</span>
                             </div>
                             <ul className="encoder-list">
                                {encoders.length > 0 ? encoders.map(enc => (
                                    <li 
                                        key={enc.id} 
                                        className={`encoder-item ${selectedEncoderId === enc.id ? 'selected' : ''}`}
                                        onClick={() => setSelectedEncoderId(enc.id)}
                                    >
                                        <div className="encoder-status">
                                            {isBroadcasting && enc.enabled ? (
                                                <VUMeter analyserNode={analyserNode} isBroadcasting={isBroadcasting} />
                                            ) : (
                                                 <>
                                                    <Icon name={enc.status === 'error' ? 'error' : (enc.status === 'active' ? 'check_circle' : (enc.status === 'connecting' ? 'sync' : 'remove_circle'))} className={enc.status === 'connecting' ? 'spin' : ''} style={{color: enc.status === 'error' ? 'var(--accent-red)' : (enc.status === 'active' ? 'var(--accent-green)' : 'var(--text-tertiary)')}}/>
                                                    <span className={`status-text status-${enc.status}`}>{enc.statusMessage}</span>
                                                </>
                                            )}
                                        </div>
                                        <span><input type="radio" name="encoder-enabled-radio" checked={enc.enabled} onChange={e => toggleEncoderEnabled(enc.id, e.target.checked)} onClick={e => e.stopPropagation()} /></span>
                                        <span>{enc.name}</span>
                                        <span className="encoder-address">{`${enc.address}:${enc.port}`}</span>
                                    </li>
                                )) : (
                                    <li className="empty-encoder-list">Nenhum codificador configurado. Clique em 'Adicionar'.</li>
                                )}
                             </ul>
                        </div>
                        
                        <div className="encoder-controls">
                            <button className="btn-add" onClick={handleAddEncoder}>+ Adicionar</button>
                            <button className="btn-remove" onClick={handleDeleteEncoder} disabled={!selectedEncoderId}>- Remover</button>
                            <button className="btn-edit" onClick={handleEditEncoder} disabled={!selectedEncoderId}><Icon name="edit"/> Editar</button>
                        </div>
                    </div>

                    <div className="modal-footer">
                        <button className="btn-confirm" onClick={onClose}>OK</button>
                    </div>
                </div>
            </div>
            {isEditorOpen && (
                <EncoderEditorModal 
                    onClose={() => setIsEditorOpen(false)} 
                    onSave={handleSaveEncoder}
                    existingEncoder={editingEncoder}
                    setConfirmation={setConfirmation}
                />
            )}
        </>
    );
};