import React, { useState, useRef } from 'react';
// Carregamos o lamejs globalmente pelo index.html, então não precisamos de import aqui.
import { Encoder } from '../../types';
import { Icon } from '../Icon';
import { VUMeter } from './VUMeter';
import { EncoderEditorModal } from './EncoderEditorModal';

// Interface
interface StreamingInstance {
    encoderId: string;
    webSocket: WebSocket;
    scriptProcessorNode: ScriptProcessorNode;
    mp3Encoder: any; // Usamos 'any' pois o tipo vem do script global
}

export const TransmissaoModal = ({ 
    isOpen, 
    onClose, 
    encoders, 
    setEncoders,
    analyserNodeRef,
    setConfirmation,
    ensureAudioContext,
} : { 
    isOpen: boolean; 
    onClose: () => void; 
    encoders: Encoder[];
    setEncoders: React.Dispatch<React.SetStateAction<Encoder[]>>;
    analyserNodeRef: React.RefObject<AnalyserNode | null>;
    setConfirmation: (conf: any) => void;
    ensureAudioContext: () => void;
}) => {
    const [isBroadcasting, setIsBroadcasting] = useState(false);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingEncoder, setEditingEncoder] = useState<Encoder | null>(null);
    const [selectedEncoderId, setSelectedEncoderId] = useState<string | null>(null);
    
    const streamingInstancesRef = useRef<Map<string, StreamingInstance>>(new Map());
    const audioContextRef = useRef<AudioContext | null>(null);

    const stopStreamingInstance = (instance: StreamingInstance) => {
        if (instance.scriptProcessorNode && audioContextRef.current) {
            try {
                instance.scriptProcessorNode.disconnect();
                instance.scriptProcessorNode.onaudioprocess = null;
            } catch (e) { console.warn("Erro ao desconectar ScriptProcessorNode:", e); }
        }

        if (instance.webSocket) {
            if (instance.webSocket.readyState === WebSocket.OPEN) {
                try {
                    const finalMp3buf = instance.mp3Encoder.flush();
                    if (finalMp3buf && finalMp3buf.length > 0) {
                        instance.webSocket.send(finalMp3buf.buffer);
                    }
                } catch (e) {
                    console.warn("Erro ao fazer flush do MP3 encoder:", e);
                }
            }
            instance.webSocket.close();
        }
    };

    const handleToggleBroadcast = (activate: boolean) => {
        if (activate) {
            
            ensureAudioContext(); 
            const currentAnalyser = analyserNodeRef.current;

            if (!currentAnalyser) {
                setConfirmation({ title: "Erro", message: "A fonte de áudio não pôde ser iniciada.", isAlert: true, onConfirm: () => setConfirmation(null) });
                setIsBroadcasting(false); 
                return;
            }

            const encodersToActivate = encoders.filter(e => e.enabled);
            if (encodersToActivate.length === 0) {
                setConfirmation({ title: "Nenhum Codificador", message: "Nenhum codificador está ativado.", isAlert: true, onConfirm: () => setConfirmation(null) });
                setIsBroadcasting(false);
                return;
            }
            
            setIsBroadcasting(true);
            audioContextRef.current = currentAnalyser.context as AudioContext;
            const sampleRate = audioContextRef.current.sampleRate;

            encodersToActivate.forEach(encoder => {
                try {
                    // Usando a variável global 'lamejs' carregada pelo index.html
                    const mp3Encoder = new (window as any).lamejs.Mp3Encoder(1, sampleRate, encoder.bitrate);
                    
                    const proxyUrl = `ws://localhost:8080/`;
                    const webSocket = new WebSocket(proxyUrl);
                    webSocket.binaryType = 'arraybuffer';

                    webSocket.onopen = () => {
                        const headers = {
                            serverType: encoder.serverType, address: encoder.address, port: encoder.port, mountOrSid: encoder.mountOrSid,
                            password: encoder.password, bitrate: encoder.bitrate, sampleRate: sampleRate, stationName: encoder.stationName || 'Minha Webradio',
                            stationGenre: encoder.stationGenre || 'Variado', stationUrl: encoder.stationUrl || 'https://minhawebradio.com',
                        };
                        webSocket.send(JSON.stringify({ type: 'headers', data: headers }));
                        setEncoders(prev => prev.map(enc => enc.id === encoder.id ? { ...enc, status: 'active', statusMessage: 'Ativo' } : enc));

                        const scriptProcessorNode = audioContextRef.current!.createScriptProcessor(4096, 1, 1);
                        const instance: StreamingInstance = { encoderId: encoder.id, webSocket, scriptProcessorNode, mp3Encoder };
                        streamingInstancesRef.current.set(encoder.id, instance);

                        scriptProcessorNode.onaudioprocess = (e) => {
                            const inputBuffer = e.inputBuffer.getChannelData(0);
                            const samples = new Int16Array(inputBuffer.length);
                            for (let i = 0; i < inputBuffer.length; i++) {
                                samples[i] = inputBuffer[i] * 32767;
                            }

                            const mp3buf = mp3Encoder.encodeBuffer(samples);
                            if (mp3buf && mp3buf.length > 0) {
                                if (webSocket.readyState === WebSocket.OPEN) {
                                    webSocket.send(mp3buf.buffer);
                                }
                            }
                        };
                        currentAnalyser.connect(scriptProcessorNode);
                        scriptProcessorNode.connect(audioContextRef.current!.destination);
                    };

                    webSocket.onerror = (error) => {
                        console.error(`[Frontend] ERRO no WebSocket para o encoder ${encoder.name}:`, error);
                        setEncoders(prev => prev.map(enc => enc.id === encoder.id ? { ...enc, status: 'error', statusMessage: 'Erro de Conexão' } : enc));
                        const instance = streamingInstancesRef.current.get(encoder.id);
                        if (instance) stopStreamingInstance(instance);
                        streamingInstancesRef.current.delete(encoder.id);
                    };

                    webSocket.onclose = (event) => {
                        console.log(`[Frontend] WebSocket FECHADO para o encoder ${encoder.name}. Código: ${event.code}`);
                        setEncoders(prev => prev.map(enc => enc.id === encoder.id && enc.status !== 'inactive' ? { ...enc, status: 'inactive', statusMessage: 'Desconectado' } : enc));
                        const instance = streamingInstancesRef.current.get(encoder.id);
                        if (instance) stopStreamingInstance(instance);
                        streamingInstancesRef.current.delete(encoder.id);
                    };
                } catch (err) {
                    console.error("Erro CRÍTICO ao tentar iniciar a transmissão:", err);
                    setConfirmation({ title: "Erro Crítico", message: `Não foi possível iniciar o codificador. Verifique o console. Erro: ${(err as Error).message}`, isAlert: true, onConfirm: () => setConfirmation(null) });
                    setIsBroadcasting(false);
                }
            });

        } else {
            setIsBroadcasting(false);
            streamingInstancesRef.current.forEach(instance => stopStreamingInstance(instance));
            streamingInstancesRef.current.clear();
            setEncoders(prev => prev.map(enc => ({ ...enc, status: 'inactive', statusMessage: 'Desativado' })));
        }
    };

    // O resto do seu arquivo, sem alterações...
    const toggleEncoderEnabled = (id: string, enabled: boolean) => {
        setEncoders(prev => prev.map(enc => ({ ...enc, enabled: enc.id === id ? enabled : false })));
    };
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
                                    <li key={enc.id} className={`encoder-item ${selectedEncoderId === enc.id ? 'selected' : ''}`} onClick={() => setSelectedEncoderId(enc.id)}>
                                        <div className="encoder-status">
                                            {isBroadcasting && enc.enabled ? (
                                                <VUMeter analyserNode={analyserNodeRef.current} isBroadcasting={isBroadcasting} />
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