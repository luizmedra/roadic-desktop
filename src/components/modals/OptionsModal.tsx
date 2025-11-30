import React, { useState, useEffect, useRef } from 'react';
import { Icon } from '../Icon';
import * as db from '../../db';

export const OptionsModal = ({
    isOpen,
    onClose,
    duckingVolume,
    onDuckingVolumeChange,
    openWeatherApiKey,
    onOpenWeatherApiKeyUpdate,
    manualLocation,
    onManualLocationUpdate,
    geminiApiKey,
    onGeminiApiKeyUpdate,
    exchangeRateApiKey,
    onExchangeRateApiKeyUpdate,
    rssFeedUrl,
    onRssFeedUrlUpdate,
    setConfirmation,
    inputDevices,
    outputDevices,
    selectedInput,
    onInputSelect,
    selectedOutput,
    onOutputSelect,
    selectedCueOutput,
    onCueOutputSelect,
} : {
    isOpen: boolean;
    onClose: () => void;
    duckingVolume: number,
    onDuckingVolumeChange: (volume: number) => void,
    openWeatherApiKey: string,
    onOpenWeatherApiKeyUpdate: (key: string) => void,
    manualLocation: string,
    onManualLocationUpdate: (location: string) => void,
    geminiApiKey: string,
    onGeminiApiKeyUpdate: (key: string) => void,
    exchangeRateApiKey: string,
    onExchangeRateApiKeyUpdate: (key: string) => void,
    rssFeedUrl: string,
    onRssFeedUrlUpdate: (url: string) => void,
    setConfirmation: (conf: any) => void,
    inputDevices: MediaDeviceInfo[],
    outputDevices: MediaDeviceInfo[],
    selectedInput: string,
    onInputSelect: (deviceId: string) => void,
    selectedOutput: string,
    onOutputSelect: (deviceId: string) => void,
    selectedCueOutput: string,
    onCueOutputSelect: (deviceId: string) => void,
}) => {
    const [localWeatherApiKey, setLocalWeatherApiKey] = useState(openWeatherApiKey);
    const [localManualLocation, setLocalManualLocation] = useState(manualLocation);
    const [localGeminiApiKey, setLocalGeminiApiKey] = useState(geminiApiKey);
    const [localExchangeRateApiKey, setLocalExchangeRateApiKey] = useState(exchangeRateApiKey);
    const [localRssUrl, setLocalRssUrl] = useState(rssFeedUrl);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        setLocalWeatherApiKey(openWeatherApiKey);
        setLocalManualLocation(manualLocation);
        setLocalGeminiApiKey(geminiApiKey);
        setLocalExchangeRateApiKey(exchangeRateApiKey);
        setLocalRssUrl(rssFeedUrl);
    }, [openWeatherApiKey, manualLocation, geminiApiKey, exchangeRateApiKey, rssFeedUrl, isOpen]);

    if (!isOpen) return null;

    const handleSave = () => {
        onOpenWeatherApiKeyUpdate(localWeatherApiKey);
        onManualLocationUpdate(localManualLocation);
        onGeminiApiKeyUpdate(localGeminiApiKey);
        onExchangeRateApiKeyUpdate(localExchangeRateApiKey);
        onRssFeedUrlUpdate(localRssUrl);
        setConfirmation({
            title: "Opções Salvas",
            message: "Suas configurações foram salvas no armazenamento local do navegador.",
            isAlert: true,
            onConfirm: () => setConfirmation(null),
        });
        onClose();
    };

    const handleBackup = async () => {
        try {
            const data = await db.exportAllData();
            const blob = new Blob([data], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `roadic_backup_${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error("Backup failed:", error);
            setConfirmation({
                title: "Erro no Backup",
                message: "Falha ao criar o arquivo de backup.",
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
        }
    };

    const handleRestoreClick = () => {
        fileInputRef.current?.click();
    };

    const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const content = event.target?.result as string;
                await db.importAllData(content);
                setConfirmation({
                    title: "Restauração Concluída",
                    message: "Os dados foram restaurados com sucesso. A aplicação será recarregada.",
                    isAlert: true,
                    onConfirm: () => window.location.reload(),
                });
            } catch (error) {
                console.error("Restore failed:", error);
                setConfirmation({
                    title: "Erro na Restauração",
                    message: "O arquivo de backup parece estar corrompido ou inválido.",
                    isAlert: true,
                    onConfirm: () => setConfirmation(null),
                });
            }
        };
        reader.readAsText(file);
        e.target.value = ''; // Reset input
    };

    const volumeToDb = (vol: number) => (20 * Math.log10(vol)).toFixed(1);
    
    const inputOptions = inputDevices.map(device => ({ value: device.deviceId, label: device.label || `Microfone ${inputDevices.indexOf(device) + 1}` }));
    const outputOptions = outputDevices.map(device => ({ value: device.deviceId, label: device.label || `Saída de Áudio ${outputDevices.indexOf(device) + 1}` }));


    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content options-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="tune"/> Opções Gerais</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="options-modal-body">
                    <div className="options-section">
                        <h4>Áudio</h4>
                        <div className="form-group" style={{ marginBottom: '16px' }}>
                            <label htmlFor="audio-input-select">Microfone (Entrada)</label>
                            <select id="audio-input-select" value={selectedInput} onChange={e => onInputSelect(e.target.value)}>
                                {inputOptions.length > 0 ? inputOptions.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                )) : <option>Nenhum microfone encontrado</option>}
                            </select>
                        </div>
                        <div className="form-group" style={{ marginBottom: '16px' }}>
                            <label htmlFor="audio-output-select">Saída Principal (Master/PGM)</label>
                            <select id="audio-output-select" value={selectedOutput} onChange={e => onOutputSelect(e.target.value)}>
                                 {outputOptions.length > 0 ? outputOptions.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                )) : <option>Nenhuma saída de áudio encontrada</option>}
                            </select>
                        </div>
                        <div className="form-group" style={{ marginBottom: '16px' }}>
                            <label htmlFor="audio-cue-select">Saída de Pré-Escuta (Cue)</label>
                            <select id="audio-cue-select" value={selectedCueOutput} onChange={e => onCueOutputSelect(e.target.value)}>
                                 {outputOptions.length > 0 ? outputOptions.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                )) : <option>Nenhuma saída de áudio encontrada</option>}
                            </select>
                        </div>
                        <div className="form-group">
                            <label htmlFor="duckingVolume">Volume da Música com Microfone Ativo</label>
                            <p className="db-label">{volumeToDb(duckingVolume)} dB</p>
                            <input
                                id="duckingVolume"
                                type="range"
                                min="0.0316" // Approx -30dB
                                max="0.3162" // Approx -10dB
                                step="0.001"
                                value={duckingVolume}
                                onChange={(e) => onDuckingVolumeChange(Number(e.target.value))}
                            />
                        </div>
                    </div>

                    <div className="options-section">
                        <h4>Backup e Dados</h4>
                        <p className="form-hint" style={{ marginBottom: '12px' }}>
                            Exporte todas as configurações, playlists, agendamentos e biblioteca para um arquivo de segurança.
                        </p>
                        <div style={{ display: 'flex', gap: '12px' }}>
                            <button onClick={handleBackup} className="btn-secondary" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                <Icon name="download" /> Fazer Backup
                            </button>
                            <button onClick={handleRestoreClick} className="btn-secondary" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                <Icon name="upload" /> Restaurar Backup
                            </button>
                            <input 
                                type="file" 
                                ref={fileInputRef} 
                                style={{ display: 'none' }} 
                                accept=".json" 
                                onChange={handleRestoreFileChange} 
                            />
                        </div>
                    </div>

                    <div className="options-section">
                        <h4>Inteligência Artificial</h4>
                        <div className="form-group">
                            <label htmlFor="geminiApiKeyInput">Chave de API (Google Gemini)</label>
                            <input
                                id="geminiApiKeyInput"
                                type="password"
                                value={localGeminiApiKey}
                                onChange={(e) => setLocalGeminiApiKey(e.target.value)}
                                placeholder="Cole sua chave de API do Google Gemini aqui"
                            />
                            <p className="form-hint">
                                Necessário para a função "Assistente de Conteúdo".{' '}
                                <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer">
                                    Crie sua chave de API gratuita no Google AI Studio.
                                </a>
                            </p>
                        </div>
                    </div>

                    <div className="options-section">
                        <h4>Integrações Externas</h4>
                        <div className="form-group" style={{ marginBottom: '16px' }}>
                            <label htmlFor="weatherApiKeyInput">Chave de API (OpenWeatherMap)</label>
                             <input
                                id="weatherApiKeyInput"
                                type="password"
                                value={localWeatherApiKey}
                                onChange={(e) => setLocalWeatherApiKey(e.target.value)}
                                placeholder="Cole sua chave de API aqui"
                            />
                            <p className="form-hint">Necessário para as funções de clima.</p>
                        </div>
                        
                        <div className="form-group" style={{ marginBottom: '16px' }}>
                            <label htmlFor="manualLocationInput">Localização Manual</label>
                             <input
                                id="manualLocationInput"
                                type="text"
                                value={localManualLocation}
                                onChange={(e) => setLocalManualLocation(e.target.value)}
                                placeholder="Ex: Porto Alegre, RS, BR"
                            />
                            <p className="form-hint">
                                Recomendado: <strong>Cidade, Estado, BR</strong> para maior precisão. Deixe em branco para detectar pelo IP.
                            </p>
                        </div>

                        <div className="form-group">
                            <label htmlFor="exchangeRateApiKeyInput">Chave de API (ExchangeRate-API)</label>
                             <input
                                id="exchangeRateApiKeyInput"
                                type="password"
                                value={localExchangeRateApiKey}
                                onChange={(e) => setLocalExchangeRateApiKey(e.target.value)}
                                placeholder="Cole sua chave de API aqui"
                            />
                            <p className="form-hint">
                                Necessário para cotação de moedas. Obtenha uma chave gratuita em{' '}
                                <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">
                                    exchangerate-api.com
                                </a>.
                            </p>
                        </div>
                    </div>

                    <div className="form-group options-section">
                        <h4>Gerador de Caracteres (Ticker)</h4>
                        <label htmlFor="rssUrlInput">URL do Feed RSS para Notícias</label>
                         <input
                            id="rssUrlInput"
                            type="text"
                            value={localRssUrl}
                            onChange={(e) => setLocalRssUrl(e.target.value)}
                            placeholder="Ex: https://g1.globo.com/rss/g1/brasil/"
                        />
                        <p className="form-hint">Insira a URL de um feed RSS para exibir os títulos no ticker.</p>
                    </div>

                </div>
                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleSave}>Salvar e Fechar</button>
                </div>
            </div>
        </div>
    );
};