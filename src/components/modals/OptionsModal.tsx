import React, { useState, useEffect } from 'react';
import { Icon } from '../Icon';

export const OptionsModal = ({
    isOpen,
    onClose,
    duckingVolume,
    onDuckingVolumeChange,
    openWeatherApiKey,
    onOpenWeatherApiKeyUpdate,
    geminiApiKey,
    onGeminiApiKeyUpdate,
    exchangeRateApiKey,
    onExchangeRateApiKeyUpdate,
    rssFeedUrl,
    onRssFeedUrlUpdate,
    setConfirmation
} : {
    isOpen: boolean,
    onClose: () => void,
    duckingVolume: number,
    onDuckingVolumeChange: (volume: number) => void,
    openWeatherApiKey: string,
    onOpenWeatherApiKeyUpdate: (key: string) => void,
    geminiApiKey: string,
    onGeminiApiKeyUpdate: (key: string) => void,
    exchangeRateApiKey: string,
    onExchangeRateApiKeyUpdate: (key: string) => void,
    rssFeedUrl: string,
    onRssFeedUrlUpdate: (url: string) => void,
    setConfirmation: (conf: any) => void
}) => {
    const [localWeatherApiKey, setLocalWeatherApiKey] = useState(openWeatherApiKey);
    const [localGeminiApiKey, setLocalGeminiApiKey] = useState(geminiApiKey);
    const [localExchangeRateApiKey, setLocalExchangeRateApiKey] = useState(exchangeRateApiKey);
    const [localRssUrl, setLocalRssUrl] = useState(rssFeedUrl);

    useEffect(() => {
        setLocalWeatherApiKey(openWeatherApiKey);
        setLocalGeminiApiKey(geminiApiKey);
        setLocalExchangeRateApiKey(exchangeRateApiKey);
        setLocalRssUrl(rssFeedUrl);
    }, [openWeatherApiKey, geminiApiKey, exchangeRateApiKey, rssFeedUrl, isOpen]);

    if (!isOpen) return null;

    const handleSave = () => {
        onOpenWeatherApiKeyUpdate(localWeatherApiKey);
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

    const volumeToDb = (vol: number) => (20 * Math.log10(vol)).toFixed(1);

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content options-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="tune"/> Opções Gerais</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="options-modal-body">
                    <div className="form-group options-section">
                        <h4>Áudio</h4>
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
                            <p className="form-hint">Necessário para as funções de clima e localização.</p>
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